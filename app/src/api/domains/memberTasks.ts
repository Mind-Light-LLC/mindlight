import { api } from '../client';

/**
 * Read-only data module for employee-to-employee tasks (`nonprofit_member_tasks`).
 *
 * Reads go direct under RLS (org-membership scoped). WRITES DO NOT live here:
 * task creation routes through the governed `member-task-assign` work-item gate
 * (`assistantActions.execute` -> `phil_work_items` -> the approval-time handler),
 * so this module never inserts, updates, or deletes a task row.
 *
 * The viewer is resolved from the auth session here, so callers (e.g. HomeView)
 * never have to thread a profile id. Nothing in this module reads tier, payment,
 * or partnership signals.
 */

/**
 * Interim row type for `nonprofit_member_tasks`. The table is added by the
 * migration in this slice but is not applied yet, so it is absent from the
 * generated `Database` type. Once the migration is applied and
 * `npm run types:supabase` regenerates, replace this with
 * `Database['public']['Tables']['nonprofit_member_tasks']['Row']`.
 */
export interface NonprofitMemberTaskRow {
  id: string;
  nonprofit_id: string;
  assigner_profile_id: string;
  assignee_profile_id: string;
  title: string;
  body: string | null;
  status: string;
  source: string;
  work_item_id: string | null;
  /** ISO deadline (migration 20260617061748); null when the task has no due date. */
  due_date: string | null;
  /** 'low' | 'medium' | 'high' (migration 20260617061748); defaults to 'medium'. */
  priority: string;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

export interface MemberTasksResult {
  data: NonprofitMemberTaskRow[];
  error: { message: string } | null;
}

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * table. One localized cast (no `any`); remove when the generated type lands.
 */
interface MemberTasksSelect {
  eq(column: string, value: string): MemberTasksSelect;
  not(column: string, operator: string, value: null): MemberTasksSelect;
  order(
    column: string,
    options: { ascending: boolean },
  ): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
interface MemberTasksClient {
  from(table: string): { select(columns: string): MemberTasksSelect };
}

const TASK_COLUMNS =
  'id, nonprofit_id, assigner_profile_id, assignee_profile_id, title, body, status, source, work_item_id, due_date, priority, created_at, updated_at, completed_at';

/** Statuses whose task is still open (not yet resolved) for inbox deadlines. */
const OPEN_TASK_STATUSES = new Set(['open', 'in_progress']);

function asRows(data: unknown): NonprofitMemberTaskRow[] {
  return Array.isArray(data) ? (data as NonprofitMemberTaskRow[]) : [];
}

async function currentUserId(): Promise<string | null> {
  const auth = api.supabase?.auth;
  if (typeof auth?.getSession === 'function') {
    const res = await auth.getSession();
    if (res.error) return null;
    return res.data?.session?.user?.id ?? null;
  }
  if (typeof auth?.getUser === 'function') {
    const res = await auth.getUser();
    if (res.error) return null;
    return res.data?.user?.id ?? null;
  }
  return null;
}

/** Tasks a teammate posted to the viewer, newest first. Empty when signed out. */
export async function listMemberTasksAssignedToMe(nonprofitId: string): Promise<MemberTasksResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as MemberTasksClient;
  const res = await client
    .from('nonprofit_member_tasks')
    .select(TASK_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('assignee_profile_id', userId)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/** Tasks the viewer posted to teammates, newest first. Empty when signed out. */
export async function listMemberTasksPostedByMe(nonprofitId: string): Promise<MemberTasksResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as MemberTasksClient;
  const res = await client
    .from('nonprofit_member_tasks')
    .select(TASK_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('assigner_profile_id', userId)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Tasks assigned to the viewer that carry a deadline (non-null due_date), soonest
 * due first. Open vs closed and the today-or-later cutoff are applied by the pure
 * inbox mapper (deterministic, injectable clock); this read only scopes to the
 * viewer as assignee and to rows that have a due date. Empty when signed out.
 */
export async function listMemberTaskDeadlinesForMe(
  nonprofitId: string,
): Promise<MemberTasksResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as MemberTasksClient;
  const res = await client
    .from('nonprofit_member_tasks')
    .select(TASK_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .eq('assignee_profile_id', userId)
    .not('due_date', 'is', null)
    .order('due_date', { ascending: true });
  return { data: asRows(res.data), error: res.error };
}

/**
 * All tasks for one org, newest first. Read-only and RLS-scoped: the
 * `nonprofit_member_tasks` select policy already allows ANY active org member to
 * read every org task (the data contract describes member-task read as "any org
 * member"), so this powers the org-wide People lens (who is working on what
 * across all grants) without a me-scoped filter. Empty when signed out or when
 * no org id is supplied. There is no write path here.
 */
export async function listMemberTasksForNonprofit(nonprofitId: string): Promise<MemberTasksResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as MemberTasksClient;
  const res = await client
    .from('nonprofit_member_tasks')
    .select(TASK_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('created_at', { ascending: false });
  return { data: asRows(res.data), error: res.error };
}

/** Whether a member-task row is still open (not yet resolved). */
export function isOpenMemberTask(row: NonprofitMemberTaskRow): boolean {
  return OPEN_TASK_STATUSES.has(row.status);
}

export const memberTasksApi = {
  listAssignedToMe: listMemberTasksAssignedToMe,
  listPostedByMe: listMemberTasksPostedByMe,
  listDeadlinesForMe: listMemberTaskDeadlinesForMe,
  listForNonprofit: listMemberTasksForNonprofit,
};
