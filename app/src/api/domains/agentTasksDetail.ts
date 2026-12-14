import api from '@api/client';
import { AGENT_TASK_COLUMNS, agentTaskFromRow, type PhilAgentTask } from './agentTasks';
import { AGENT_WORK_ITEM_STATUSES, type PhilWorkItemRow } from './intelligence/agentTaskFeed';

/**
 * One background task in full, for the result view (`?task=<id>`).
 *
 * Kept beside `agentTasks.ts` rather than inside it so the list, get and stop reads that file
 * owns stay as they are. Same table, same owner-only RLS: a task that is not the caller's reads
 * as no row.
 */

/** One finished step of a task, as the worker recorded it in `result.steps`. */
export interface PhilAgentTaskStep {
  index: number;
  summary: string;
}

/**
 * A task with what was asked and what each step found.
 *
 * Steps come from the task row's own `result.steps`, which the worker writes as each run ends.
 * The step ledger (`task_run_steps`, keyed `run_key = agent:<id>`) stays service-role only on
 * purpose: its rows carry raw tool results that can quote record excerpts
 * (20261019181645_task_run_steps.sql). `startedAt` and `finishedAt` are the times the browser
 * may read; per-step clock times need an owner-checked server read and are not exposed here.
 */
export interface PhilAgentTaskDetail extends PhilAgentTask {
  instructions: string;
  steps: PhilAgentTaskStep[];
  workItemIds: string[];
  /** Why the run ended early (`stopped`, `flag_off`, ...), or null. */
  endReason: string | null;
}

type DetailRow = Parameters<typeof agentTaskFromRow>[0] & {
  instructions?: string | null;
  result?: unknown;
};

export const AGENT_TASK_DETAIL_COLUMNS = `${AGENT_TASK_COLUMNS}, instructions, result`;

/**
 * Every `phil_work_items` column, named, because the rows go to `buildLedger` as whole
 * `PhilWorkItemRow`s and a star select hides a dropped column until render time.
 */
export const AGENT_TASK_WORK_ITEM_COLUMNS =
  'id, nonprofit_id, assistant_key, conversation_id, task_id, capability_key, title, description, status, priority, draft_action, approval_route, trace, requested_by, assigned_to, approved_by, approved_at, executed_at, rejected_at, resolution_note, created_at, updated_at, entity_version, observed_clock, decision_observed_clock, escalation_at, decided_out_of_route, decided_out_of_route_reason';

/** The most work items one task's result view lists. */
export const AGENT_TASK_WORK_ITEM_LIMIT = 50;
const MAX_RESULT_STEPS = 50;
const MAX_STEP_SUMMARY = 2000;

/** Work items a task staged carry `approval_route.origin = agent:<id>`. */
export function agentTaskOrigin(taskId: string): string {
  return `agent:${taskId.trim()}`;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function stepsFrom(raw: unknown): PhilAgentTaskStep[] {
  if (!Array.isArray(raw)) return [];
  const out: PhilAgentTaskStep[] = [];
  for (const item of raw) {
    const row = record(item);
    const summary = typeof row?.summary === 'string' ? row.summary.trim() : '';
    const index = row?.index;
    if (!summary || typeof index !== 'number' || !Number.isInteger(index) || index < 0) continue;
    out.push({ index, summary: summary.slice(0, MAX_STEP_SUMMARY) });
  }
  return out.sort((a, b) => a.index - b.index).slice(0, MAX_RESULT_STEPS);
}

export function agentTaskDetailFromRow(row: DetailRow): PhilAgentTaskDetail {
  const result = record(row.result);
  const ids = Array.isArray(result?.workItemIds) ? result.workItemIds : [];
  return {
    ...agentTaskFromRow(row),
    instructions: typeof row.instructions === 'string' ? row.instructions.trim() : '',
    steps: stepsFrom(result?.steps),
    workItemIds: ids.filter((id): id is string => typeof id === 'string' && id.length > 0),
    endReason: typeof result?.reason === 'string' && result.reason ? result.reason : null,
  };
}

const asError = (value: unknown): Error =>
  value instanceof Error ? value : new Error(String(value ?? 'Unknown error'));

export const agentTaskDetailApi = {
  /**
   * One task with what was asked and its recorded steps, or null when it is not the caller's
   * (RLS filters on the owner) or does not exist. Callers read nothing else about a task until
   * this returns a row, so a link to someone else's task shows nothing.
   */
  getDetail: async (
    taskId: string,
  ): Promise<{ data: PhilAgentTaskDetail | null; error: Error | null }> => {
    const id = taskId.trim();
    if (!id) return { data: null, error: new Error('A task id is required.') };
    const r = await api.query('phil_agent_tasks', (q) =>
      q.select(AGENT_TASK_DETAIL_COLUMNS).eq('id', id).is('deleted_at', null).limit(1),
    );
    if (r.error) return { data: null, error: asError(r.error) };
    const row = ((r.data ?? []) as DetailRow[])[0];
    return { data: row ? agentTaskDetailFromRow(row) : null, error: null };
  },

  /**
   * The work items a task staged (`approval_route.origin = agent:<id>`), oldest first. Members
   * can read their org's work items, so call this only after `getDetail` proved the task is the
   * caller's. Decisions stay on `assistantActions.executeWorkItem` / `rejectWorkItem`.
   */
  listWorkItems: async (
    nonprofitId: string,
    taskId: string,
  ): Promise<{ data: PhilWorkItemRow[]; error: Error | null }> => {
    const orgId = nonprofitId.trim();
    const id = taskId.trim();
    if (!orgId || !id)
      return { data: [], error: new Error('A nonprofit and task id are required.') };
    const r = await api.query('phil_work_items', (q) =>
      q
        .select(AGENT_TASK_WORK_ITEM_COLUMNS)
        .eq('nonprofit_id', orgId)
        .eq('approval_route->>origin', agentTaskOrigin(id))
        .in('status', [...AGENT_WORK_ITEM_STATUSES])
        .order('created_at', { ascending: true })
        .limit(AGENT_TASK_WORK_ITEM_LIMIT),
    );
    if (r.error) return { data: [], error: asError(r.error) };
    return { data: (r.data ?? []) as PhilWorkItemRow[], error: null };
  },
};
