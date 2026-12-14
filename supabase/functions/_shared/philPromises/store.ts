/**
 * Phil promise ledger store over an injected table client (Edge / Deno).
 *
 * Every write is service role (20261013181826_phil_promises.sql): the browser
 * only reads. Status moves are conditional on the row still being open, so a
 * kept promise is never re-broken and a broken one is never quietly kept by a
 * late retry. No `any`, no em dashes.
 */

import {
  type PhilPromise,
  PROMISE_STATUSES,
  type PromiseRowsClient,
  type PromiseStatus,
  type PromiseStore,
  type RecordPromiseInput,
} from './types.ts';

export const PROMISE_COLUMNS =
  'id, nonprofit_id, user_id, thread_id, statement, kind, due_at, status, owner_job_id, kept_at, source_turn_id, created_at';

/** Default kind when the caller names none; mirrors the column default. */
export const DEFAULT_PROMISE_KIND = 'follow_up';
const KIND_SHAPE = /^[a-z][a-z0-9_]{0,39}$/;
const STATEMENT_MAX = 500;
const LIST_CAP = 200;
const SWEEP_CAP = 1000;

function str(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function statusOf(value: unknown): PromiseStatus | null {
  return PROMISE_STATUSES.find((s) => s === value) ?? null;
}

/** Map one raw row; null when it is not a well-formed promise. */
export function toPromise(raw: Record<string, unknown>): PhilPromise | null {
  const id = str(raw.id);
  const nonprofitId = str(raw.nonprofit_id);
  const userId = str(raw.user_id);
  const statement = str(raw.statement);
  const status = statusOf(raw.status);
  if (!id || !nonprofitId || !userId || !statement || !status) return null;
  return {
    id,
    nonprofitId,
    userId,
    threadId: str(raw.thread_id),
    statement,
    kind: str(raw.kind) ?? DEFAULT_PROMISE_KIND,
    dueAt: str(raw.due_at),
    status,
    ownerJobId: str(raw.owner_job_id),
    keptAt: str(raw.kept_at),
    sourceTurnId: str(raw.source_turn_id),
    createdAt: str(raw.created_at) ?? '',
  };
}

function toPromises(rows: Record<string, unknown>[]): PhilPromise[] {
  return rows.map(toPromise).filter((p): p is PhilPromise => p !== null);
}

/** True when a job result hands off to a continuation that carries the same promise. */
export function isContinued(result: Record<string, unknown> | null): boolean {
  return result !== null && result.continued === true;
}

function validate(input: RecordPromiseInput): { statement: string; kind: string } {
  const statement = input.statement.trim();
  if (statement.length === 0 || statement.length > STATEMENT_MAX) {
    throw new Error(`promise statement must be 1 to ${STATEMENT_MAX} characters`);
  }
  const kind = input.kind ?? DEFAULT_PROMISE_KIND;
  if (!KIND_SHAPE.test(kind)) throw new Error(`promise kind "${kind}" is not snake case`);
  if (!input.nonprofitId || !input.userId) throw new Error('promise needs an org and a person');
  return { statement, kind };
}

export function createPromiseStore(
  client: PromiseRowsClient,
  now: () => Date = () => new Date(),
): PromiseStore {
  async function moveOpen(
    filter: { id?: string; nonprofitId?: string; ownerJobId?: string },
    to: 'kept' | 'broken' | 'cancelled',
  ): Promise<number> {
    const { rows, error } = await client.update(
      { ...filter, status: 'open' },
      { status: to, kept_at: to === 'kept' ? now().toISOString() : null },
    );
    if (error) throw new Error(`phil_promises update failed: ${error}`);
    return rows.length;
  }

  return {
    async recordPromise(input) {
      const { statement, kind } = validate(input);
      const { rows, error } = await client.insert({
        nonprofit_id: input.nonprofitId,
        user_id: input.userId,
        thread_id: input.threadId ?? null,
        statement,
        kind,
        due_at: input.dueAt ?? null,
        owner_job_id: input.ownerJobId ?? null,
        source_turn_id: input.sourceTurnId ?? null,
      });
      if (error) throw new Error(`phil_promises insert failed: ${error}`);
      const promise = rows.length > 0 ? toPromise(rows[0]) : null;
      if (!promise) throw new Error('phil_promises insert returned no row');
      return promise;
    },

    async keepPromise(promiseId, nonprofitId) {
      return (await moveOpen({ id: promiseId, nonprofitId }, 'kept')) > 0;
    },

    async breakPromise(promiseId, nonprofitId) {
      return (await moveOpen({ id: promiseId, nonprofitId }, 'broken')) > 0;
    },

    async keepPromisesForJob(jobId, result) {
      if (isContinued(result)) return 0;
      return await moveOpen({ ownerJobId: jobId }, 'kept');
    },

    async cancelPromise(promiseId, nonprofitId) {
      return (await moveOpen({ id: promiseId, nonprofitId }, 'cancelled')) > 0;
    },

    async cancelPromisesForJob(jobId, nonprofitId) {
      return await moveOpen({ ownerJobId: jobId, nonprofitId }, 'cancelled');
    },

    async breakPromisesForFailedJobs(findFailedJobIds) {
      const { rows, error } = await client.select({ status: 'open' }, SWEEP_CAP);
      if (error) throw new Error(`phil_promises read failed: ${error}`);
      const owned = toPromises(rows).filter(
        (p): p is PhilPromise & { ownerJobId: string } => p.ownerJobId !== null,
      );
      if (owned.length === 0) return 0;
      const uniqueJobIds = [...new Set(owned.map((p) => p.ownerJobId))];
      const failedSet = new Set(await findFailedJobIds(uniqueJobIds));
      if (failedSet.size === 0) return 0;
      let broken = 0;
      for (const p of owned) {
        if (!failedSet.has(p.ownerJobId)) continue;
        if ((await moveOpen({ id: p.id, nonprofitId: p.nonprofitId }, 'broken')) > 0) {
          broken += 1;
        }
      }
      return broken;
    },

    async listOpenPromises(nonprofitId) {
      const { rows, error } = await client.select({ nonprofitId, status: 'open' }, LIST_CAP);
      if (error) throw new Error(`phil_promises read failed: ${error}`);
      return toPromises(rows);
    },

    async overduePromises(at) {
      const { rows, error } = await client.select(
        { status: 'open', dueBefore: at.toISOString() },
        LIST_CAP,
      );
      if (error) throw new Error(`phil_promises read failed: ${error}`);
      return toPromises(rows);
    },
  };
}
