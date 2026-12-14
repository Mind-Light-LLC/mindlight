/**
 * What a finished phil_jobs attempt means for the promise it carries
 * (Edge / Deno). Used by phil-job-worker's runJob after phil_jobs_finish.
 *
 * A job carries a promise as `payload.promiseId`. Chained jobs (the connector
 * import) carry the same id on every link, and every link but the last
 * reports `continued: true`; only the last link keeps the promise. A terminal
 * failure (status `failed`, no retry left) breaks it. A retry (`pending`), a
 * staged result (`awaiting_approval`) and a lost lease on a retryable attempt
 * (null) leave it open. The caller (runJob) passes `failed` for a lost lease
 * on the final attempt too, and the worker tick sweeps open promises whose
 * owning `phil_jobs` row reached `failed` via expired-lease claim cleanup, so
 * a promise is never orphaned.
 *
 * Fail soft by construction: settleJobPromise and sweepOrphanedFailedJobPromises
 * never throw, so a ledger outage can never fail or retry a job or worker tick.
 * No `any`, no em dashes.
 */

import type { PhilJob, PhilJobStatus } from '../philJobs/types.ts';
import { isContinued } from './store.ts';
import type { FailedJobIdsLookup, PromiseStore } from './types.ts';

export interface PromiseSettlement {
  promiseId: string;
  to: 'kept' | 'broken';
}

/** The two moves the worker makes; a PromiseStore satisfies it. */
export type PromiseSettler = Pick<PromiseStore, 'keepPromise' | 'breakPromise'>;

/** Sweep surface for breaking open promises owned by terminally failed jobs. */
export type OrphanPromiseSweeper = Pick<PromiseStore, 'breakPromisesForFailedJobs'>;

export function promiseIdOf(job: PhilJob): string | null {
  const id = job.payload.promiseId;
  return typeof id === 'string' && id.trim().length > 0 ? id.trim() : null;
}

/** Pure: the promise move this transition implies, or null for none. */
export function promiseSettlementFor(
  job: PhilJob,
  status: PhilJobStatus | null,
  result: Record<string, unknown> | null,
): PromiseSettlement | null {
  const promiseId = promiseIdOf(job);
  if (!promiseId) return null;
  if (status === 'completed' && !isContinued(result)) return { promiseId, to: 'kept' };
  if (status === 'failed') return { promiseId, to: 'broken' };
  return null;
}

export type PromiseLog = (message: string, detail: Record<string, unknown>) => void;

const defaultLog: PromiseLog = (message, detail) => console.error(message, detail);

/**
 * Apply the settlement, if any. Never throws. `settler` is resolved lazily so
 * a job with no promise never constructs a client. Returns the move applied
 * (true), not applicable or not open (false), or failed (null).
 */
export async function settleJobPromise(
  settler: PromiseSettler | null | (() => PromiseSettler | null),
  job: PhilJob,
  status: PhilJobStatus | null,
  result: Record<string, unknown> | null,
  log: PromiseLog = defaultLog,
): Promise<boolean | null> {
  const settlement = promiseSettlementFor(job, status, result);
  if (!settlement) return false;
  const detail = { jobId: job.id, promiseId: settlement.promiseId, to: settlement.to };
  try {
    const ledger = typeof settler === 'function' ? settler() : settler;
    if (!ledger) {
      log('[phil-promises] no ledger configured; promise left open', detail);
      return null;
    }
    return settlement.to === 'kept'
      ? await ledger.keepPromise(settlement.promiseId, job.nonprofit_id)
      : await ledger.breakPromise(settlement.promiseId, job.nonprofit_id);
  } catch (err) {
    const error = err instanceof Error ? err.message.slice(0, 300) : 'unknown error';
    log('[phil-promises] promise write failed; job outcome unchanged', { ...detail, error });
    return null;
  }
}

/**
 * Fail-soft worker-tick sweep for open promises whose owning `phil_jobs` row has
 * `status = 'failed'` (for example, when a worker isolate died mid-attempt on
 * its final attempt and `phil_jobs_claim` expired the lease). Never throws.
 */
export async function sweepOrphanedFailedJobPromises(
  sweeper: OrphanPromiseSweeper | null | (() => OrphanPromiseSweeper | null),
  findFailedJobIds: FailedJobIdsLookup | null | undefined,
  log: PromiseLog = defaultLog,
): Promise<number | null> {
  if (!findFailedJobIds) return 0;
  try {
    const ledger = typeof sweeper === 'function' ? sweeper() : sweeper;
    if (!ledger) return 0;
    return await ledger.breakPromisesForFailedJobs(findFailedJobIds);
  } catch (err) {
    const error = err instanceof Error ? err.message.slice(0, 300) : 'unknown error';
    log('[phil-promises] orphan promise sweep failed; worker tick unchanged', { error });
    return null;
  }
}
