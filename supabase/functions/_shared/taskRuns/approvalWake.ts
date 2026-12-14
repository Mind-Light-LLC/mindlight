/**
 * Approval wake and multi-tick step-budget continuation helpers for task runs
 * (Phil v1 track B2 + AO4).
 * No `any`, no em dashes.
 */

import type { PhilJobOutcome } from '../philJobs/types.ts';
import {
  buildStepCheckpoint,
  type TaskRunResumePayload,
  type TaskRunStepCheckpoint,
} from './checkpoints.ts';
import { createStepCursor, type StepCursor, type StepLedger } from './steps.ts';
import {
  type EnqueueJobInput,
  type EnqueueResult,
  TASK_RUN_KIND,
  type TaskRunStore,
} from './types.ts';

export type ApprovalDecisionPhase =
  'approved' | 'executing' | 'executed' | 'rejected' | 'cancelled';

export const MAX_STEP_CONTINUATION_TICKS = 8 as const;

export class StepBudgetYieldError extends Error {
  override readonly name = 'StepBudgetYieldError';
  constructor(readonly nextStepIndex: number) {
    super(`task_run turn budget reached before step ${nextStepIndex}`);
  }
}

export interface ApprovalWakeInput {
  nonprofitId: string;
  userId: string;
  installId: string;
  scheduledFor: string;
  fromRunId: string;
  workItemId: string;
  outcome: 'approved' | 'declined';
  decisionPhase?: ApprovalDecisionPhase;
  completedSteps: readonly TaskRunStepCheckpoint[];
  now: Date;
  runKey?: string;
  payloadHash?: string;
  promiseId?: string;
}

export interface StepContinuationPayload {
  runKey: string;
  fromJobId: string;
  nextStepIndex: number;
  tickIndex: number;
  completedSteps: readonly TaskRunStepCheckpoint[];
}

export interface StepContinuationEnqueueInput {
  nonprofitId: string;
  userId: string;
  installId: string;
  scheduledFor: string;
  runKey: string;
  fromJobId: string;
  nextStepIndex: number;
  tickIndex: number;
  completedSteps: readonly TaskRunStepCheckpoint[];
  trigger?: unknown;
  promiseId?: string;
  now: Date;
}

export function buildApprovalWakeEnqueueInput(input: ApprovalWakeInput): EnqueueJobInput {
  const resumeAtStep = Math.max(1, input.completedSteps.length);
  const resume: TaskRunResumePayload & { payloadHash?: string } = {
    fromRunId: input.fromRunId,
    resumeAtStep,
    completedSteps: [...input.completedSteps],
    approvalOutcome: input.outcome,
    workItemId: input.workItemId,
    ...(input.runKey ? { runKey: input.runKey } : {}),
    ...(input.payloadHash ? { payloadHash: input.payloadHash } : {}),
  };
  const run = input.runKey ?? input.fromRunId;
  if (input.decisionPhase && !/^[0-9a-f]{64}$/.test(input.payloadHash ?? '')) {
    throw new Error('a decision phase requires its payload hash');
  }
  const phase = input.decisionPhase ? `:${input.decisionPhase}:${input.payloadHash}` : '';

  return {
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    kind: TASK_RUN_KIND,
    payload: {
      installId: input.installId,
      scheduledFor: input.scheduledFor,
      resume,
      ...(input.promiseId ? { promiseId: input.promiseId } : {}),
    },
    idempotencyKey: `task_run_resume:${run}:${input.workItemId}:${input.outcome}${phase}`,
    runAfter: input.now,
  };
}

export async function enqueueApprovalWake(
  store: Pick<TaskRunStore, 'enqueue'>,
  input: ApprovalWakeInput,
): Promise<EnqueueResult> {
  return await store.enqueue(buildApprovalWakeEnqueueInput(input));
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseStepContinuation(
  payload: Record<string, unknown>,
): StepContinuationPayload | null {
  if (!('stepContinuation' in payload)) return null;
  const raw = payload.stepContinuation;
  if (!isPlainObject(raw)) return null;
  const runKey = typeof raw.runKey === 'string' ? raw.runKey.trim() : '';
  const fromJobId = typeof raw.fromJobId === 'string' ? raw.fromJobId.trim() : '';
  const { nextStepIndex, tickIndex } = raw;
  if (!runKey || runKey.length > 200 || !fromJobId || fromJobId.length > 200) return null;
  if (typeof nextStepIndex !== 'number' || !Number.isInteger(nextStepIndex) || nextStepIndex <= 0) {
    return null;
  }
  if (
    typeof tickIndex !== 'number' ||
    !Number.isInteger(tickIndex) ||
    tickIndex <= 0 ||
    tickIndex > MAX_STEP_CONTINUATION_TICKS
  ) {
    return null;
  }
  if (!Array.isArray(raw.completedSteps)) return null;
  const completedSteps: TaskRunStepCheckpoint[] = [];
  for (const item of raw.completedSteps) {
    if (
      !isPlainObject(item) ||
      typeof item.stepIndex !== 'number' ||
      !Number.isInteger(item.stepIndex) ||
      item.stepIndex < 0 ||
      typeof item.turnIndex !== 'number' ||
      !Number.isInteger(item.turnIndex) ||
      item.turnIndex < 0 ||
      typeof item.toolCall !== 'string' ||
      !item.toolCall.trim() ||
      typeof item.resultDigest !== 'string' ||
      typeof item.completedAt !== 'string' ||
      !item.completedAt.trim()
    ) {
      return null;
    }
    completedSteps.push({
      stepIndex: item.stepIndex,
      turnIndex: item.turnIndex,
      toolCall: item.toolCall.trim(),
      resultDigest: item.resultDigest,
      completedAt: item.completedAt.trim(),
    });
  }
  return { runKey, fromJobId, nextStepIndex, tickIndex, completedSteps };
}

export function buildStepContinuationEnqueueInput(
  input: StepContinuationEnqueueInput,
): EnqueueJobInput {
  return {
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    kind: TASK_RUN_KIND,
    payload: {
      installId: input.installId,
      scheduledFor: input.scheduledFor,
      ...(input.trigger !== undefined ? { trigger: input.trigger } : {}),
      ...(input.promiseId ? { promiseId: input.promiseId } : {}),
      stepContinuation: {
        runKey: input.runKey,
        fromJobId: input.fromJobId,
        nextStepIndex: input.nextStepIndex,
        tickIndex: input.tickIndex,
        completedSteps: [...input.completedSteps],
      },
    },
    idempotencyKey: `task_run_continue:${input.runKey}:step:${input.nextStepIndex}:tick:${input.tickIndex}`,
    runAfter: input.now,
  };
}

export async function enqueueStepContinuation(
  store: Pick<TaskRunStore, 'enqueue'>,
  input: StepContinuationEnqueueInput,
): Promise<EnqueueResult> {
  return await store.enqueue(buildStepContinuationEnqueueInput(input));
}

function summarizeStepValue(value: unknown): string {
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (isPlainObject(value)) {
    if (typeof value.summary === 'string' && value.summary.trim()) return value.summary.trim();
    if (typeof value.text === 'string' && value.text.trim()) return value.text.trim();
  }
  return 'completed';
}

export async function openBudgetedStepSession(args: {
  ledger: StepLedger;
  nonprofitId: string;
  runKey: string;
  jobId: string;
  tickIndex: number;
  turnBudgetMs: number;
  now: () => Date;
  clock?: () => number;
}): Promise<{ cursor: StepCursor; steps: StepCursor; hasYielded: () => boolean }> {
  const prior = await args.ledger.list(args.nonprofitId, args.runKey);
  const priorDone = new Set(prior.filter((r) => r.status === 'succeeded').map((r) => r.stepIndex));
  const cursor = createStepCursor({
    nonprofitId: args.nonprofitId,
    runKey: args.runKey,
    jobId: args.jobId,
    startIndex: 0,
    ledger: args.ledger,
    prior,
  });
  const startClock = args.clock ? args.clock() : args.now().getTime();
  const startWall = Date.now();
  const elapsed = () =>
    args.clock
      ? args.clock() - startClock
      : Math.max(args.now().getTime() - startClock, Date.now() - startWall);
  let yielded = false;
  const steps: StepCursor = {
    get runKey() {
      return cursor.runKey;
    },
    get nextIndex() {
      return cursor.nextIndex;
    },
    get replayed() {
      return cursor.replayed;
    },
    get executed() {
      return cursor.executed;
    },
    async step<T>(
      tool: string,
      stepArgs: unknown,
      exec: (ctx: { idempotencyKey: string; stepIndex: number }) => Promise<T>,
    ): Promise<T> {
      if (
        !priorDone.has(cursor.nextIndex) &&
        cursor.executed.length > 0 &&
        args.tickIndex < MAX_STEP_CONTINUATION_TICKS &&
        elapsed() >= args.turnBudgetMs
      ) {
        yielded = true;
        throw new StepBudgetYieldError(cursor.nextIndex);
      }
      return await cursor.step(tool, stepArgs, exec);
    },
  };
  return { cursor, steps, hasYielded: () => yielded };
}

export async function settleBudgetContinuation(args: {
  ledger: StepLedger;
  store: Pick<TaskRunStore, 'enqueue'>;
  nonprofitId: string;
  userId: string;
  installId: string;
  scheduledFor: string;
  runKey: string;
  jobId: string;
  tickIndex: number;
  resumedFromStep: number;
  cursor: StepCursor;
  payload: Record<string, unknown>;
  now: Date;
}): Promise<PhilJobOutcome> {
  let savedRows;
  try {
    savedRows = await args.ledger.list(args.nonprofitId, args.runKey);
  } catch {
    return { kind: 'failed', error: 'durable step ledger unavailable', retryable: true };
  }
  const completedAt = args.now.toISOString();
  const checkpoints = savedRows
    .filter((row) => row.status === 'succeeded')
    .sort((a, b) => a.stepIndex - b.stepIndex)
    .map((row) =>
      buildStepCheckpoint({
        stepIndex: row.stepIndex,
        turnIndex: args.tickIndex,
        toolCall: row.tool,
        resultSummary: summarizeStepValue(row.result),
        stagedWorkItemIds: [],
        completedAt,
      }),
    );
  const nextTickIndex = args.tickIndex + 1;
  const enqueued = await enqueueStepContinuation(args.store, {
    nonprofitId: args.nonprofitId,
    userId: args.userId,
    installId: args.installId,
    scheduledFor: args.scheduledFor,
    runKey: args.runKey,
    fromJobId: args.jobId,
    nextStepIndex: args.cursor.nextIndex,
    tickIndex: nextTickIndex,
    completedSteps: checkpoints,
    ...(args.payload.trigger !== undefined ? { trigger: args.payload.trigger } : {}),
    ...(typeof args.payload.promiseId === 'string' ? { promiseId: args.payload.promiseId } : {}),
    now: args.now,
  });
  if (enqueued.status === 'failed') {
    return {
      kind: 'failed',
      error: `step continuation enqueue failed: ${enqueued.reason}`,
      retryable: true,
    };
  }
  return {
    kind: 'succeeded',
    result: {
      status: 'continuing',
      continued: true,
      runKey: args.runKey,
      tickIndex: args.tickIndex,
      nextTickIndex,
      resumedFromStep: args.resumedFromStep,
      nextStep: args.cursor.nextIndex,
      replayedSteps: [...args.cursor.replayed],
      executedSteps: [...args.cursor.executed],
      completedSteps: checkpoints,
      continuation: enqueued,
    },
  };
}
