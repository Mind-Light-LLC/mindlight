import { api } from '../client';

/**
 * Data module for the donor record's activity: logged interactions
 * (`donor_interactions`) and donor-linked follow-ups (`nonprofit_member_tasks`
 * rows carrying a `donor_key`).
 *
 * THE DONOR KEY. This schema has no donors table. A donor is an in-memory
 * aggregate that `src/features/donors/hooks/useDonorList.ts` builds by grouping
 * `donations`, keyed by normalized email and, absent an email, by normalized
 * name. Every row written here carries that same derived key, produced by the
 * one shared normalizer in `src/features/donors/donor-activity/donorKey.ts`, so
 * the write path and the read path cannot disagree about who a donor is.
 * `crm_contact_id` and `donor_email` are provenance, never identity.
 *
 * REACHABILITY. Every call runs as the signed-in user through the session
 * client. There is no service-role path here, so the tables' RLS policies are
 * the only authority:
 *   - `donor_interactions` (added by 20260805143122): select / insert / update /
 *     delete each scoped to `_internal.is_member_of_tenant(nonprofit_id) or
 *     _internal.is_platform_admin()`, insert additionally pinning `created_by`
 *     to `auth.uid()`. anon is revoked.
 *   - `nonprofit_member_tasks` (pre-existing, introspected against prod
 *     2026-08-05, not recalled): "Team can read member tasks" lets any org
 *     member read every task in the org; "Team can post member tasks" requires
 *     `assigner_profile_id = auth.uid()` plus an assignee who is also a member
 *     of the same org; "Assigner or assignee can update member tasks" requires
 *     membership and (assigner or assignee = uid). There is NO delete policy,
 *     so this module offers complete and never delete.
 *
 * Follow-ups created here are SELF-ASSIGNED (assigner = assignee = the viewer).
 * Assigning work to another teammate stays with the governed
 * `member-task-assign` work-item gate that `memberTasks.ts` documents; a
 * personal reminder about a donor is not that, and the insert policy above
 * permits it directly.
 *
 * NOTHING HERE THROWS. Every function resolves to `{ data, error }`, including
 * on a rejected promise, because a bare `await` on a throwing client is how a
 * failed write ends up showing a success toast.
 */

export type DonorInteractionKind = 'note' | 'call' | 'meeting' | 'email' | 'letter' | 'event';

/** The kinds the log form offers, in the order it offers them. */
export const DONOR_INTERACTION_KINDS: readonly DonorInteractionKind[] = [
  'note',
  'call',
  'meeting',
  'email',
  'letter',
  'event',
] as const;

/**
 * Interim row type for `donor_interactions`. The table is created by the
 * migration in this slice and is not applied yet, so it is absent from the
 * generated `Database` type. Once applied and `npm run types:supabase` has run,
 * replace this with `Database['public']['Tables']['donor_interactions']['Row']`.
 */
export interface DonorInteractionRow {
  id: string;
  nonprofit_id: string;
  donor_key: string;
  crm_contact_id: string | null;
  donor_email: string | null;
  kind: DonorInteractionKind;
  /** When it HAPPENED. Not the insert time; `created_at` is that. */
  occurred_at: string;
  subject: string | null;
  body: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CreateDonorInteractionInput {
  nonprofit_id: string;
  donor_key: string;
  kind: DonorInteractionKind;
  /** ISO timestamp. Defaults to now when omitted. */
  occurred_at?: string;
  subject?: string;
  body?: string;
  crm_contact_id?: string | null;
  donor_email?: string | null;
}

/**
 * A `nonprofit_member_tasks` row with the two donor-linkage columns added by
 * migration 20260805143122. Null `donor_key` means an ordinary teammate task.
 */
export interface DonorTaskRow {
  id: string;
  nonprofit_id: string;
  assigner_profile_id: string;
  assignee_profile_id: string;
  title: string;
  body: string | null;
  status: string;
  source: string;
  due_date: string | null;
  priority: string;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
  donor_key: string | null;
  donor_label: string | null;
}

export interface CreateDonorFollowUpInput {
  nonprofit_id: string;
  donor_key: string;
  /** Display name captured at creation time, for the Today strip. */
  donor_label: string;
  title: string;
  body?: string;
  /** ISO timestamp; null or omitted means no deadline. */
  due_date?: string | null;
  priority?: 'low' | 'medium' | 'high';
}

type ErrorShape = { message: string } | null;

export interface DonorInteractionsResult {
  data: DonorInteractionRow[];
  error: ErrorShape;
}
export interface DonorInteractionResult {
  data: DonorInteractionRow | null;
  error: ErrorShape;
}
export interface DonorTasksResult {
  data: DonorTaskRow[];
  error: ErrorShape;
}
export interface DonorTaskResult {
  data: DonorTaskRow | null;
  error: ErrorShape;
}

/**
 * Structurally-typed view of the supabase query builder for the two tables the
 * generated `Database` type does not yet describe. Localized casts only, no
 * `any`; remove when the generated types land.
 */
interface QueryResponse {
  data: unknown;
  error: ErrorShape;
}
interface Filter extends PromiseLike<QueryResponse> {
  eq(column: string, value: string): Filter;
  is(column: string, value: null): Filter;
  not(column: string, operator: string, value: null): Filter;
  in(column: string, values: string[]): Filter;
  order(column: string, options: { ascending: boolean; nullsFirst?: boolean }): Filter;
  limit(count: number): Filter;
  select(columns: string): Filter;
  single(): PromiseLike<QueryResponse>;
}
interface Table {
  select(columns: string): Filter;
  insert(values: Record<string, unknown>): Filter;
  update(values: Record<string, unknown>): Filter;
}
interface ActivityClient {
  from(table: string): Table;
}

// Table names are written as literals at every `.from()` rather than hoisted
// into constants. `scripts/tools/schema/referenceScan.mjs` only resolves a
// string literal there, so a hoisted name makes this module's entire database
// surface invisible to `schema:gate` and the attestation silently covers
// nothing. Legibility is not worth an unproven surface.
const INTERACTION_COLUMNS =
  'id, nonprofit_id, donor_key, crm_contact_id, donor_email, kind, occurred_at, subject, body, created_by, created_at, updated_at';

const TASK_COLUMNS =
  'id, nonprofit_id, assigner_profile_id, assignee_profile_id, title, body, status, source, due_date, priority, completed_at, created_at, updated_at, donor_key, donor_label';

/** Statuses whose task is still open. Mirrors `isOpenMemberTask`. */
const OPEN_STATUSES = ['open', 'in_progress'];

/** Hard ceiling on one donor's timeline read, so a pathological org cannot stall the sheet. */
const INTERACTION_LIMIT = 200;

function client(): ActivityClient {
  return api.supabase as unknown as ActivityClient;
}

function asError(e: unknown): { message: string } {
  return { message: e instanceof Error ? e.message : String(e) };
}

async function currentUserId(): Promise<string | null> {
  try {
    const auth = await api.supabase.auth.getUser();
    return auth.data.user?.id ?? null;
  } catch {
    return null;
  }
}

function rows<T>(data: unknown): T[] {
  return Array.isArray(data) ? (data as T[]) : [];
}

function row<T>(data: unknown): T | null {
  return data && typeof data === 'object' ? (data as T) : null;
}

/**
 * Every live interaction logged for one donor in one org, newest first. Returns
 * an empty list with no error when signed out or missing an argument, so a
 * loading surface renders its honest empty state rather than an error banner.
 *
 * LIVE means `deleted_at is null`. The table carries the row contract's soft
 * delete, so "delete" never removes a row; a read that does not filter it would
 * keep rendering retracted notes on the donor's timeline forever. Nothing sets
 * `deleted_at` yet, which is exactly why the filter belongs here now rather
 * than after the first retraction ships.
 */
export async function listDonorInteractions(
  nonprofitId: string,
  donorKey: string,
): Promise<DonorInteractionsResult> {
  if (!nonprofitId || !donorKey) return { data: [], error: null };
  const userId = await currentUserId();
  if (!userId) return { data: [], error: null };
  try {
    const res = await client()
      .from('donor_interactions')
      .select(INTERACTION_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .eq('donor_key', donorKey)
      .is('deleted_at', null)
      .order('occurred_at', { ascending: false })
      .limit(INTERACTION_LIMIT);
    return { data: rows<DonorInteractionRow>(res.data), error: res.error };
  } catch (e) {
    return { data: [], error: asError(e) };
  }
}

/**
 * Log one interaction under the user session. `created_by` is set to the current
 * `auth.uid()` so the insert policy passes, and `tenant_id` is written equal to
 * `nonprofit_id` because the table's check constraint requires it.
 */
export async function createDonorInteraction(
  input: CreateDonorInteractionInput,
): Promise<DonorInteractionResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!input.nonprofit_id || !input.donor_key) {
    return { data: null, error: { message: 'Missing nonprofit id or donor' } };
  }
  const subject = (input.subject ?? '').trim();
  const body = (input.body ?? '').trim();
  if (!subject && !body) {
    return { data: null, error: { message: 'Write something before saving' } };
  }
  try {
    const res = await client()
      .from('donor_interactions')
      .insert({
        nonprofit_id: input.nonprofit_id,
        tenant_id: input.nonprofit_id,
        donor_key: input.donor_key,
        crm_contact_id: input.crm_contact_id ?? null,
        donor_email: input.donor_email ?? null,
        kind: input.kind,
        occurred_at: input.occurred_at || new Date().toISOString(),
        subject: subject || null,
        body: body || null,
        created_by: userId,
      })
      .select(INTERACTION_COLUMNS)
      .single();
    return { data: row<DonorInteractionRow>(res.data), error: res.error };
  } catch (e) {
    return { data: null, error: asError(e) };
  }
}

/**
 * Every OPEN donor-linked follow-up in one org, soonest deadline first, undated
 * ones last. "Open + overdue" is one query on purpose: overdue is not a stored
 * status, it is an open task whose `due_date` has passed, and deriving it in the
 * pure model keeps the read from depending on the client's clock.
 */
export async function listDonorTasks(nonprofitId: string): Promise<DonorTasksResult> {
  if (!nonprofitId) return { data: [], error: null };
  const userId = await currentUserId();
  if (!userId) return { data: [], error: null };
  try {
    const res = await client()
      .from('nonprofit_member_tasks')
      .select(TASK_COLUMNS)
      .eq('nonprofit_id', nonprofitId)
      .not('donor_key', 'is', null)
      .in('status', OPEN_STATUSES)
      .order('due_date', { ascending: true, nullsFirst: false });
    return { data: rows<DonorTaskRow>(res.data), error: res.error };
  } catch (e) {
    return { data: [], error: asError(e) };
  }
}

/**
 * Create a self-assigned follow-up about a donor. Assigner and assignee are both
 * the signed-in user: that is the only shape the table's insert policy accepts
 * without the governed assignment gate, and it is what a personal reminder is.
 */
export async function createDonorFollowUp(
  input: CreateDonorFollowUpInput,
): Promise<DonorTaskResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const title = (input.title ?? '').trim();
  if (!input.nonprofit_id || !input.donor_key || !title) {
    return { data: null, error: { message: 'Missing nonprofit id, donor, or title' } };
  }
  try {
    const res = await client()
      .from('nonprofit_member_tasks')
      .insert({
        nonprofit_id: input.nonprofit_id,
        assigner_profile_id: userId,
        assignee_profile_id: userId,
        title,
        body: (input.body ?? '').trim() || null,
        status: 'open',
        source: 'donor_followup',
        due_date: input.due_date || null,
        priority: input.priority ?? 'medium',
        donor_key: input.donor_key,
        donor_label: (input.donor_label ?? '').trim() || null,
      })
      .select(TASK_COLUMNS)
      .single();
    return { data: row<DonorTaskRow>(res.data), error: res.error };
  } catch (e) {
    return { data: null, error: asError(e) };
  }
}

/**
 * Mark one follow-up complete. The update policy admits only the assigner or the
 * assignee, so a teammate's task returns zero rows rather than changing.
 */
export async function completeDonorTask(taskId: string): Promise<DonorTaskResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  if (!taskId) return { data: null, error: { message: 'Missing task id' } };
  try {
    const res = await client()
      .from('nonprofit_member_tasks')
      // 'done', not 'completed': the live CHECK admits open | in_progress | done |
      // cancelled, so 'completed' failed with 23514 on every call.
      .update({ status: 'done', completed_at: new Date().toISOString() })
      .eq('id', taskId)
      .select(TASK_COLUMNS)
      .single();
    return { data: row<DonorTaskRow>(res.data), error: res.error };
  } catch (e) {
    return { data: null, error: asError(e) };
  }
}

export const donorActivityApi = {
  listInteractions: listDonorInteractions,
  createInteraction: createDonorInteraction,
  listTasks: listDonorTasks,
  createFollowUp: createDonorFollowUp,
  completeTask: completeDonorTask,
};
