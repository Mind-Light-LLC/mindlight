import api from '@api/client';

/**
 * Phil's background tasks, the browser half (`public.phil_agent_tasks`,
 * 20261210021833_agent_tasks.sql).
 *
 * The `agent-task-start` Edge function inserts a row when the person presses Start, and the
 * `agent_task` job in `phil-job-worker` writes progress and the result with the service role.
 * RLS lets a person read only their own tasks in an org where they hold an active seat, and the
 * column grant lets the browser UPDATE `stop_requested_at` and nothing else. A trigger keeps the
 * first stop request and stamps it with the server clock, so the value sent here only has to
 * be non-null. No user id is passed from the browser: RLS filters on `auth.uid()`.
 */

export type PhilAgentTaskStatus = 'queued' | 'running' | 'done' | 'failed' | 'stopped';
/** The Phil notice channel names (`phil_agent_tasks.notify.channels`). */
export type PhilAgentTaskChannel = 'inbox' | 'imessage' | 'sms' | 'email';

export interface PhilAgentTask {
  id: string;
  threadId: string | null;
  workspaceTab?: string | null;
  title: string;
  kind: string;
  status: PhilAgentTaskStatus;
  stepsTotal: number;
  stepsDone: number;
  etaSeconds: number | null;
  notifyChannels: PhilAgentTaskChannel[];
  resultSummary: string | null;
  needsReviewCount: number;
  stopRequestedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

/** The running tray and the dashboard show the newest tasks; older ones stay in the table. */
export const AGENT_TASKS_PAGE = 25;

export const AGENT_TASK_COLUMNS =
  'id, thread_id, workspace_tab, title, kind, status, steps_total, steps_done, eta_seconds, notify, result_summary, needs_review_count, stop_requested_at, started_at, finished_at, created_at, updated_at';

type TaskRow = {
  id: string;
  thread_id: string | null;
  workspace_tab?: string | null;
  title: string | null;
  kind: string | null;
  status: string | null;
  steps_total: number | null;
  steps_done: number | null;
  eta_seconds: number | null;
  notify: unknown;
  result_summary: string | null;
  needs_review_count: number | null;
  stop_requested_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string | null;
};

const STATUSES: PhilAgentTaskStatus[] = ['queued', 'running', 'done', 'failed', 'stopped'];
const CHANNELS: PhilAgentTaskChannel[] = ['inbox', 'imessage', 'sms', 'email'];
const TERMINAL: ReadonlySet<PhilAgentTaskStatus> = new Set(['done', 'failed', 'stopped']);

export function isAgentTaskFinished(status: PhilAgentTaskStatus): boolean {
  return TERMINAL.has(status);
}

function count(value: number | null): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function channelsFrom(notify: unknown): PhilAgentTaskChannel[] {
  if (!notify || typeof notify !== 'object' || Array.isArray(notify)) return ['inbox'];
  const raw = (notify as Record<string, unknown>).channels;
  if (!Array.isArray(raw)) return ['inbox'];
  const out = CHANNELS.filter((c) => raw.includes(c));
  return out.length > 0 ? out : ['inbox'];
}

export function agentTaskFromRow(row: TaskRow): PhilAgentTask {
  const status = (STATUSES as string[]).includes(row.status ?? '')
    ? (row.status as PhilAgentTaskStatus)
    : 'queued';
  const stepsTotal = count(row.steps_total);
  const stepsDone = count(row.steps_done);
  return {
    id: row.id,
    threadId: row.thread_id,
    workspaceTab: row.workspace_tab?.trim() || null,
    title: row.title?.trim() || 'Background task',
    kind: row.kind ?? 'task',
    status,
    stepsTotal,
    stepsDone: stepsTotal > 0 ? Math.min(stepsDone, stepsTotal) : stepsDone,
    etaSeconds: typeof row.eta_seconds === 'number' ? row.eta_seconds : null,
    notifyChannels: channelsFrom(row.notify),
    resultSummary: row.result_summary?.trim() || null,
    needsReviewCount: count(row.needs_review_count),
    stopRequestedAt: row.stop_requested_at,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? row.created_at,
  };
}

const asError = (value: unknown): Error =>
  value instanceof Error ? value : new Error(String(value ?? 'Unknown error'));

export const agentTasksApi = {
  /** The signed-in person's newest background tasks in this org, newest first. */
  list: async (nonprofitId: string): Promise<{ data: PhilAgentTask[]; error: Error | null }> => {
    const orgId = nonprofitId.trim();
    if (!orgId) return { data: [], error: new Error('A nonprofit id is required.') };
    const r = await api.query('phil_agent_tasks', (q) =>
      q
        .select(AGENT_TASK_COLUMNS)
        .eq('nonprofit_id', orgId)
        .is('deleted_at', null)
        .order('created_at', { ascending: false })
        .limit(AGENT_TASKS_PAGE),
    );
    if (r.error) return { data: [], error: asError(r.error) };
    return { data: ((r.data ?? []) as TaskRow[]).map(agentTaskFromRow), error: null };
  },

  /** One task by id, or null when it is not the caller's or does not exist. */
  get: async (taskId: string): Promise<{ data: PhilAgentTask | null; error: Error | null }> => {
    const id = taskId.trim();
    if (!id) return { data: null, error: new Error('A task id is required.') };
    const r = await api.query('phil_agent_tasks', (q) =>
      q.select(AGENT_TASK_COLUMNS).eq('id', id).is('deleted_at', null).limit(1),
    );
    if (r.error) return { data: null, error: asError(r.error) };
    const row = ((r.data ?? []) as TaskRow[])[0];
    return { data: row ? agentTaskFromRow(row) : null, error: null };
  },

  /**
   * Ask a task to stop. The worker checks between steps, so the task ends as `stopped` after the
   * step in flight. Only `stop_requested_at` is granted; a repeat request keeps the first time.
   */
  requestStop: async (taskId: string): Promise<{ error: Error | null }> => {
    const id = taskId.trim();
    if (!id) return { error: new Error('A task id is required.') };
    const r = await api.update('phil_agent_tasks', id, {
      stop_requested_at: new Date().toISOString(),
    });
    return { error: r.error ? asError(r.error) : null };
  },
};
