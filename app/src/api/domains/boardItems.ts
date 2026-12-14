import api from '@api/client';
import type { ApiResponse } from '../apiClientTypes';

/**
 * The Board's two kinds of card, read together (T409).
 *
 *   nonprofit_member_tasks   teammate tasks: open, in_progress, pending_approval
 *                            (since 20260917055333), done, cancelled
 *   phil_work_items          Phil-staged proposals: pending_approval and the
 *                            decided statuses; drafts are pre-approval scratch
 *                            and stay off the board, as they stay off the agent
 *                            feed
 *
 * Reads are plain RLS reads scoped to the org. The one write here is a task's
 * stage move (open, in_progress, done), which the live policy "Assigner or
 * assignee can update member tasks" admits. A task never enters or leaves
 * pending_approval from here, and a work item is decided only through
 * `assistantActions.executeWorkItem` / `rejectWorkItem`, whose Edge handler
 * holds the named-approver rule (T408). Creating a task still goes through the
 * governed member-task-assign gate, never this module.
 */

export type BoardTaskStatus = 'open' | 'in_progress' | 'pending_approval' | 'done' | 'cancelled';

export interface BoardTaskRow {
  id: string;
  nonprofit_id: string;
  assigner_profile_id: string;
  assignee_profile_id: string;
  title: string;
  body: string | null;
  status: BoardTaskStatus | string;
  work_item_id: string | null;
  due_date: string | null;
  priority: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface BoardWorkItemRow {
  id: string;
  nonprofit_id: string;
  capability_key: string | null;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  approval_route: Record<string, unknown> | null;
  requested_by: string | null;
  assigned_to: string | null;
  approved_by: string | null;
  approved_at: string | null;
  rejected_at: string | null;
  executed_at: string | null;
  resolution_note: string | null;
  /** Named-approver window end (20260917055333); null until that migration lands. */
  escalation_at: string | null;
  decided_out_of_route: boolean | null;
  entity_version: number;
  observed_clock: number | null;
  created_at: string;
  updated_at: string;
}

export interface BoardItems {
  tasks: BoardTaskRow[];
  workItems: BoardWorkItemRow[];
}

/** The work-item statuses the board shows; drafts stay off it. */
const BOARD_WORK_ITEM_STATUSES = [
  'pending_approval',
  'approved',
  'executing',
  'executed',
  'rejected',
] as const;

const TASK_COLUMNS =
  'id, nonprofit_id, assigner_profile_id, assignee_profile_id, title, body, status, work_item_id, due_date, priority, created_at, updated_at, completed_at';
const WORK_ITEM_COLUMNS =
  'id, nonprofit_id, capability_key, title, description, status, priority, approval_route, requested_by, assigned_to, approved_by, approved_at, rejected_at, executed_at, resolution_note, escalation_at, decided_out_of_route, entity_version, observed_clock, created_at, updated_at';

/** Stage moves the board may make on a task; approval is decided elsewhere. */
export const BOARD_TASK_MOVES: ReadonlySet<string> = new Set(['open', 'in_progress', 'done']);

/** PostgREST errors are plain objects; the response contract wants an Error. */
const asError = (error: unknown): Error => {
  if (error instanceof Error) return error;
  const message =
    error &&
    typeof error === 'object' &&
    typeof (error as { message?: unknown }).message === 'string'
      ? (error as { message: string }).message
      : 'Database request failed.';
  return new Error(message);
};

type Outcome<T> = PromiseLike<{ data: T | null; error: { message: string } | null }>;

/**
 * Structurally typed view of the query builder, the same localized cast
 * memberTasks.ts makes: `escalation_at` and `decided_out_of_route` are not in
 * the generated types until 20260917055333 is applied. The chains are written
 * as `.from(...)` on purpose, so the schema scanner sees every table and column
 * this module touches; `api.query` hides them from it.
 */
interface BoardSelect<T> {
  eq(column: string, value: string): BoardSelect<T>;
  in(column: string, values: readonly string[]): BoardSelect<T>;
  order(column: string, options: { ascending: boolean }): BoardSelect<T>;
  limit(count: number): Outcome<T[]>;
}
interface BoardUpdate<T> {
  eq(column: string, value: string): { select(columns: string): { single(): Outcome<T> } };
}
interface BoardClient {
  from(table: 'nonprofit_member_tasks'): {
    select(columns: string): BoardSelect<BoardTaskRow>;
    update(patch: Record<string, string | null>): BoardUpdate<BoardTaskRow>;
  };
  from(table: 'phil_work_items'): { select(columns: string): BoardSelect<BoardWorkItemRow> };
}

const client = (): BoardClient => api.supabase as unknown as BoardClient;

export const boardItemsApi = {
  /** Both kinds of card for the org, newest first, bounded. */
  list: async (nonprofitId: string): Promise<ApiResponse<BoardItems>> => {
    const db = client();
    const [tasks, workItems] = await Promise.all([
      db
        .from('nonprofit_member_tasks')
        .select(TASK_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: false })
        .limit(200),
      db
        .from('phil_work_items')
        .select(WORK_ITEM_COLUMNS)
        .eq('nonprofit_id', nonprofitId)
        .in('status', BOARD_WORK_ITEM_STATUSES)
        .order('created_at', { ascending: false })
        .limit(100),
    ]);
    const error = tasks.error ?? workItems.error ?? null;
    if (error) return { data: null, error: asError(error) };
    return {
      data: { tasks: tasks.data ?? [], workItems: workItems.data ?? [] },
      error: null,
    };
  },

  /**
   * Move a task between the stages the board owns. `done` stamps
   * completed_at; leaving `done` clears it. Refused for any other stage, so a
   * task can never enter or leave Waiting for approval through this door.
   */
  moveTask: async (taskId: string, status: string): Promise<ApiResponse<BoardTaskRow>> => {
    if (!BOARD_TASK_MOVES.has(status)) {
      return {
        data: null,
        error: new Error('The board only moves a task between Open, In progress, and Done.'),
      };
    }
    const patch = { status, completed_at: status === 'done' ? new Date().toISOString() : null };
    const result = await client()
      .from('nonprofit_member_tasks')
      .update(patch)
      .eq('id', taskId)
      .select(TASK_COLUMNS)
      .single();
    if (result.error || !result.data) return { data: null, error: asError(result.error) };
    return { data: result.data, error: null };
  },
};
