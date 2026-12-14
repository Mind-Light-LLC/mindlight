/**
 * Phil background tasks: the contract (Edge / Deno runtime). Phil background tasks, C2.
 *
 * A background task is one `public.phil_agent_tasks` row (20261210021833_agent_tasks.sql): what
 * the person asked for, the closed action list it may stage, progress, the result and a stop
 * request. The `agent-task-start` Edge function (C3) inserts the row when the person presses
 * Start and enqueues one `agent_task` job; the `phil-job-worker` handler runs it headless,
 * checkpointing in `task_run_steps` under `run_key = agent:<id>` so it survives the 40 s worker
 * ceiling. Pure types and builders, no I/O. No `any`, no em dashes.
 */

/** The `phil_jobs.job_type` of a background task run. */
export const AGENT_TASK_KIND = 'agent_task' as const;

/** The org flag (`org_feature_flags.flag_key`) that gates the whole engine. Default off. */
export const AGENT_TASKS_FLAG = 'agent_tasks' as const;

export type AgentTaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';

/** Ration: the most planned steps one task may run (mirrors the table's CHECK). */
export const AGENT_TASK_MAX_STEPS = 50;

/**
 * Ration: the most continuation jobs one task may chain. Every tick saves at least one step
 * before it yields, and each planned step is two saved steps (turn, staging), so this bounds a
 * task at the CHECK's 50 planned steps with room for retries.
 */
export const AGENT_TASK_MAX_TICKS = 2 * AGENT_TASK_MAX_STEPS + 4;

/** The columns the worker reads. */
export interface AgentTaskRow {
  id: string;
  nonprofit_id: string;
  user_id: string;
  title: string;
  kind: string;
  instructions: string;
  allowed_actions: string[];
  status: AgentTaskStatus;
  steps_total: number;
  steps_done: number;
  notify: Record<string, unknown>;
  job_id: string | null;
  stop_requested_at: string | null;
  started_at: string | null;
  deleted_at: string | null;
}

/** What one finished task writes back. */
export interface AgentTaskFinish {
  status: Extract<AgentTaskStatus, 'done' | 'failed' | 'stopped'>;
  stepsDone: number;
  resultSummary: string;
  result: Record<string, unknown>;
  needsReviewCount: number;
  finishedAt: string;
}

export interface AgentTaskEnqueueInput {
  nonprofitId: string;
  userId: string;
  kind: typeof AGENT_TASK_KIND;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  runAfter: Date;
}

export type AgentTaskEnqueueResult =
  | { status: 'queued'; jobId: string }
  | { status: 'duplicate' }
  | { status: 'failed'; reason: string };

/** Everything the handler reads or writes. Real impl in `store.ts`; tests fake it. */
export interface AgentTaskStore {
  /** The task, or null when absent. Throws when the read fails. */
  loadTask(taskId: string): Promise<AgentTaskRow | null>;
  /** queued or running -> running, stamping the job and, the first time, `started_at`. */
  markRunning(taskId: string, jobId: string, startedAt: string | null): Promise<void>;
  /** Progress only. Throws when the write fails. */
  setStepsDone(taskId: string, stepsDone: number): Promise<void>;
  /** The final row. Only a queued or running task is changed. Throws when the write fails. */
  finish(taskId: string, fields: AgentTaskFinish): Promise<void>;
  enqueue(input: AgentTaskEnqueueInput): Promise<AgentTaskEnqueueResult>;
}

/** The run key every step of a task is saved under. */
export function agentRunKey(taskId: string): string {
  return `agent:${taskId}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface AgentTaskPayload {
  taskId: string;
  /** 0 for the first job, then 1, 2, ... for each continuation. */
  tick: number;
}

/** Parse an `agent_task` job payload. Null when it is not one this handler wrote. */
export function parseAgentTaskPayload(payload: Record<string, unknown>): AgentTaskPayload | null {
  const taskId = typeof payload.taskId === 'string' ? payload.taskId.trim() : '';
  if (!UUID.test(taskId)) return null;
  if (!('stepContinuation' in payload)) return { taskId, tick: 0 };
  const raw = payload.stepContinuation;
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const tick = (raw as Record<string, unknown>).tick;
  if (typeof tick !== 'number' || !Number.isInteger(tick) || tick < 1) return null;
  if (tick > AGENT_TASK_MAX_TICKS) return null;
  return { taskId, tick };
}

/** The first job for a task (C3's Start button). Idempotent per task. */
export function buildAgentTaskEnqueueInput(input: {
  nonprofitId: string;
  userId: string;
  taskId: string;
  now: Date;
}): AgentTaskEnqueueInput {
  return {
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    kind: AGENT_TASK_KIND,
    payload: { taskId: input.taskId },
    idempotencyKey: `agent_task:${input.taskId}`,
    runAfter: input.now,
  };
}

/** The next tick of a task that yielded to the worker ceiling. Idempotent per tick. */
export function buildAgentTaskContinuationInput(input: {
  nonprofitId: string;
  userId: string;
  taskId: string;
  tick: number;
  now: Date;
}): AgentTaskEnqueueInput {
  return {
    nonprofitId: input.nonprofitId,
    userId: input.userId,
    kind: AGENT_TASK_KIND,
    payload: { taskId: input.taskId, stepContinuation: { tick: input.tick } },
    idempotencyKey: `agent_task_continue:${input.taskId}:tick:${input.tick}`,
    runAfter: input.now,
  };
}

/** Channels the person chose for this task, read defensively from `notify`. */
export function notifyChannelsOf(notify: Record<string, unknown>): string[] {
  const raw = notify.channels;
  if (!Array.isArray(raw)) return ['inbox'];
  const out = raw.filter((c): c is string => typeof c === 'string' && c.length > 0);
  return out.length > 0 ? out : ['inbox'];
}
