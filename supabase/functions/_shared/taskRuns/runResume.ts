/**
 * Resume saved task work after an approval or execution update. The resume
 * never calls the model or executes an action. It validates the decided
 * proposal and all staged outcomes before settling the run and its promise.
 * Missing durable steps or unreadable current state wait for a retry.
 */

import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';
import type { PhilJob, PhilJobOutcome } from '../philJobs/types.ts';
import type { PromiseStore } from '../philPromises/types.ts';
import type { TaskRunResumePayload } from './checkpoints.ts';
import { inspectResumeOutcome, type ResumeOutcome } from './resumeOutcome.ts';
import {
  createStepCursor,
  stepIdempotencyKey,
  type StepCursor,
  type StepLedger,
  type StepRow,
} from './steps.ts';
import type { TaskRunInsert, TaskRunStatus } from './types.ts';

export const DECISION_STEP = 'approval_decision';
export const DELIVERED_STEP = 'run_delivered';
export const CANCELLED_STEP = 'run_cancelled';

/**
 * A run row's status, including the wait on a person (20261020215503) and a
 * declined run (`cancelled`, allowed by the table since 20261005170612).
 */
export type RunRowStatus = TaskRunStatus | 'awaiting_approval' | 'cancelled';

export type RunRowInsert = Omit<TaskRunInsert, 'status'> & { status: RunRowStatus };

/** The run rows this module writes. Real impl below; tests pass a fake. */
export interface RunStateStore {
  /** Inserts a run row whose status may be `awaiting_approval`. Returns its id. Throws on failure. */
  insertRun(row: RunRowInsert): Promise<string>;
  /** Moves a waiting run row to its settled status. Returns how many rows moved. Throws on failure. */
  settleRun(
    runId: string,
    nonprofitId: string,
    status: 'delivered' | 'cancelled',
    at: string,
  ): Promise<number>;
  /** Current evidence for every staged item. Throws on a failed read; decoded before use. */
  loadItems(nonprofitId: string, workItemIds: readonly string[]): Promise<readonly unknown[]>;
}

export type PromiseCanceller = Pick<PromiseStore, 'cancelPromise' | 'cancelPromisesForJob'>;

export interface ResumeDeps {
  stepLedger?: StepLedger;
  runStates?: RunStateStore;
  /** The promise ledger's cancel moves. Absent, a decline cancels no promise. */
  promises?: PromiseCanceller | null;
}

/** What the run's first job saved: the row it wrote and the items it staged. */
export interface SavedRun {
  runId: string | null;
  stagedIds: string[];
  lastIndex: number;
  settledBy: string | null;
}

function fail(error: string, retryable: boolean): PhilJobOutcome {
  return { kind: 'failed', error, retryable };
}

function stagedIdsOf(result: unknown): string[] {
  if (!Array.isArray(result)) return [];
  const ids: string[] = [];
  for (const raw of result) {
    if (raw === null || typeof raw !== 'object') continue;
    const action = raw as Record<string, unknown>;
    // A duplicate is the same pending row (a keyed retry gets the first one back).
    const pending = action.outcome === 'staged' || action.outcome === 'duplicate';
    if (pending && typeof action.workItemId === 'string') {
      ids.push(action.workItemId);
    }
  }
  return [...new Set(ids)];
}

/** Pure: the recorded results a resume works from. */
export function savedRunOf(prior: readonly StepRow[]): SavedRun {
  const done = prior.filter((r) => r.status === 'succeeded');
  const last = (tool: string) =>
    done.filter((r) => r.tool === tool).sort((a, b) => b.stepIndex - a.stepIndex)[0];
  const record = last('record_run');
  const settled = done.find((r) => r.tool === DELIVERED_STEP || r.tool === CANCELLED_STEP);
  return {
    runId: typeof record?.result === 'string' && record.result ? record.result : null,
    stagedIds: stagedIdsOf(last('stage_actions')?.result),
    lastIndex: prior.reduce((max, r) => Math.max(max, r.stepIndex), -1),
    settledBy: settled?.tool ?? null,
  };
}

/** The index an earlier attempt saved this exact step at, else null. */
async function savedStepIndex(
  prior: readonly StepRow[],
  runKey: string,
  tool: string,
  args: unknown,
): Promise<number | null> {
  for (const row of prior) {
    if (row.tool !== tool) continue;
    const { key } = await stepIdempotencyKey(runKey, row.stepIndex, tool, args);
    if (key === row.idempotencyKey) return row.stepIndex;
  }
  return null;
}

async function cancelPromises(
  promises: PromiseCanceller | null | undefined,
  job: PhilJob,
  runKey: string,
  nonprofitId: string,
): Promise<number> {
  if (!promises) return 0;
  const promiseId = typeof job.payload.promiseId === 'string' ? job.payload.promiseId.trim() : '';
  const byId = promiseId ? Number(await promises.cancelPromise(promiseId, nonprofitId)) : 0;
  return byId + (await promises.cancelPromisesForJob(runKey, nonprofitId));
}

export interface ResumeInput {
  job: PhilJob;
  nonprofitId: string;
  resume: TaskRunResumePayload;
  deps: ResumeDeps;
  now: () => Date;
}

export async function resumeAfterDecision(input: ResumeInput): Promise<PhilJobOutcome> {
  const { job, nonprofitId, resume, deps } = input;
  const outcome = resume.approvalOutcome;
  const workItemId = resume.workItemId;
  if (!outcome || !workItemId) return fail('resume needs a decision and its work item', false);
  const ledger = deps.stepLedger;
  const runStates = deps.runStates;
  if (!ledger || !runStates) return fail('resume is not configured', false);
  const runKey = resume.runKey ?? resume.fromRunId;

  let prior: StepRow[];
  try {
    prior = await ledger.list(nonprofitId, runKey);
  } catch {
    return fail('step ledger unreadable; the resume waits', true);
  }
  const saved = savedRunOf(prior);
  const runId = saved.runId;
  if (!runId) return fail('run has not recorded its row yet', true);
  if (!saved.stagedIds.includes(workItemId)) return fail('work item is not from this run', false);
  const base = { runId, runKey, workItemId, decision: outcome };
  if (saved.settledBy) {
    return {
      kind: 'succeeded',
      result: { ...base, status: 'already_settled', settledBy: saved.settledBy },
    };
  }

  let current: ResumeOutcome;
  try {
    current = await inspectResumeOutcome({
      rows: await runStates.loadItems(nonprofitId, saved.stagedIds),
      nonprofitId,
      stagedIds: saved.stagedIds,
      workItemId,
      outcome,
      payloadHash: resume.payloadHash,
    });
  } catch {
    return fail('current work-item evidence unreadable; the resume waits', true);
  }
  if (current.kind === 'refused') return fail(current.reason, false);

  const decisionArgs = { workItemId, outcome, payloadHash: resume.payloadHash ?? null };
  const startIndex =
    (await savedStepIndex(prior, runKey, DECISION_STEP, decisionArgs)) ?? saved.lastIndex + 1;
  const cursor = createStepCursor({
    ledger,
    nonprofitId,
    runKey,
    jobId: job.id,
    startIndex,
    prior,
  });
  const cursors: StepCursor[] = [cursor];
  const terminalCursor = async (tool: string, args: unknown): Promise<StepCursor> => {
    const terminalIndex =
      (await savedStepIndex(prior, runKey, tool, args)) ??
      Math.max(saved.lastIndex + 1, cursor.nextIndex);
    const terminal = createStepCursor({
      ledger,
      nonprofitId,
      runKey,
      jobId: job.id,
      startIndex: terminalIndex,
      prior,
    });
    cursors.push(terminal);
    return terminal;
  };
  const at = () => input.now().toISOString();
  const settleRun = async (status: 'cancelled' | 'delivered') => {
    const rowsMoved = await runStates.settleRun(runId, nonprofitId, status, at());
    if (rowsMoved !== 1) throw new Error('run state changed before settlement');
    return rowsMoved;
  };
  const report = (status: string, extra: Record<string, unknown>) => ({
    ...base,
    status,
    resumedFromStep: startIndex,
    nextStep: Math.max(...cursors.map((step) => step.nextIndex)),
    replayedSteps: cursors.flatMap((step) => [...step.replayed]),
    executedSteps: cursors.flatMap((step) => [...step.executed]),
    ...extra,
  });

  try {
    await cursor.step(DECISION_STEP, decisionArgs, () =>
      Promise.resolve({ workItemId, outcome, decidedAt: at() }),
    );
    if (current.kind === 'cancelled') {
      const args = { workItemId };
      const terminal = await terminalCursor(CANCELLED_STEP, args);
      const settled = await terminal.step(CANCELLED_STEP, args, async (ctx) => ({
        rowsMoved: await settleRun('cancelled'),
        promisesCancelled: await cancelPromises(deps.promises, job, runKey, nonprofitId),
        stepsCancelled: await ledger.cancelFrom(nonprofitId, runKey, ctx.stepIndex + 1),
      }));
      return { kind: 'succeeded', result: report('cancelled', { settled }) };
    }
    if (current.kind === 'waiting') {
      return {
        kind: 'awaiting_approval',
        result: report(current.status, { pending: current.pending }),
      };
    }
    const args = { workItemIds: saved.stagedIds };
    const terminal = await terminalCursor(DELIVERED_STEP, args);
    const settled = await terminal.step(DELIVERED_STEP, args, async () => ({
      rowsMoved: await settleRun('delivered'),
    }));
    return { kind: 'succeeded', result: report('delivered', { settled }) };
  } catch (err) {
    // A peer resume took the same index, or a write failed: a retry re-reads the ledger.
    const detail = err instanceof Error ? err.message.slice(0, 200) : 'unknown';
    return fail(`resume step failed: ${detail}`, true);
  }
}

/** Rows a resume may settle: the wait, plus staged rows written before the wait existed. */
const SETTLEABLE = ['awaiting_approval', 'delivered'];

/** The live run-state store over a SERVICE-ROLE client. Every query is org-filtered. */
export function createLiveRunStates(db: SupabaseClient): RunStateStore {
  return {
    async insertRun(row) {
      const { data, error } = await db.from('task_runs').insert(row).select('id').single();
      if (error) throw new Error(`task_runs insert failed: ${error.message}`);
      return String((data as { id?: unknown } | null)?.id ?? '');
    },
    async settleRun(runId, nonprofitId, status, at) {
      const { data, error } = await db
        .from('task_runs')
        .update({ status, finished_at: at })
        .eq('id', runId)
        .eq('nonprofit_id', nonprofitId)
        .in('status', [...SETTLEABLE, status])
        .select('id');
      if (error) throw new Error(`task_runs settle failed: ${error.code ?? error.message}`);
      return Array.isArray(data) ? data.length : 0;
    },
    async loadItems(nonprofitId, workItemIds) {
      if (workItemIds.length === 0) return [];
      const { data, error } = await db
        .from('phil_work_items')
        .select('id,nonprofit_id,status,draft_action,executed_at,trace')
        .eq('nonprofit_id', nonprofitId)
        .in('id', [...workItemIds]);
      if (error) throw new Error(`phil_work_items read failed: ${error.code ?? error.message}`);
      if (!Array.isArray(data)) throw new Error('phil_work_items read returned no row set');
      return data;
    },
  };
}
