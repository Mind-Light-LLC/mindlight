import { api } from '../client';

/**
 * Data module for grant-application milestones (`grant_application_milestones`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs
 * as the signed-in user, so the table's RLS policies (read/insert/update/delete,
 * all gated by nonprofit_team membership) are the authority. The create seam
 * sets `created_by` to the current `auth.uid()` so the insert policy passes, and
 * always stamps `source: 'human'`; the reserved 'phil' source is produced by a
 * later governed path, not by this module.
 *
 * The viewer is resolved from the auth session here, so callers (the workspace
 * hook) never have to thread a profile id. Nothing in this module reads tier,
 * payment, or partnership signals.
 */

/**
 * Interim row type for `grant_application_milestones`. The table is added by the
 * migration in this slice but is not applied yet, so it is absent from the
 * generated `Database` type. Once the migration is applied and
 * `npm run types:supabase` regenerates (in a Supabase-linked environment),
 * replace this with
 * `Database['public']['Tables']['grant_application_milestones']['Row']`.
 */
export interface GrantApplicationMilestone {
  id: string;
  nonprofit_id: string;
  application_id: string;
  title: string;
  description: string | null;
  /** ISO date (yyyy-mm-dd); null when the milestone has no target date. */
  due_date: string | null;
  /** Assignee profile id; null when unassigned. May reference a former member. */
  owner_profile_id: string | null;
  /** 'pending' | 'in_progress' | 'done' | 'skipped' (CHECK on the table). */
  status: string;
  /** 'human' | 'phil' (CHECK). This module only ever writes 'human'. */
  source: string;
  work_item_id: string | null;
  sort_order: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** Allowed milestone statuses (mirrors the table CHECK constraint). */
export type GrantMilestoneStatus = 'pending' | 'in_progress' | 'done' | 'skipped';

/** Input for creating a milestone. `source` and `created_by` are set internally. */
export interface CreateGrantMilestoneInput {
  nonprofit_id: string;
  application_id: string;
  title: string;
  description?: string | null;
  due_date?: string | null;
  owner_profile_id?: string | null;
  sort_order?: number;
}

/** Patch for updating a milestone. Only these fields are user-editable. */
export interface UpdateGrantMilestonePatch {
  title?: string;
  description?: string | null;
  due_date?: string | null;
  owner_profile_id?: string | null;
  status?: GrantMilestoneStatus;
  sort_order?: number;
}

export interface GrantMilestonesResult {
  data: GrantApplicationMilestone[];
  error: { message: string } | null;
}

export interface GrantMilestoneResult {
  data: GrantApplicationMilestone | null;
  error: { message: string } | null;
}

export interface GrantMilestoneDeleteResult {
  error: { message: string } | null;
}

type ErrorShape = { message: string } | null;

/**
 * Structurally-typed view of the supabase query builder for the not-yet-typed
 * table. Localized casts only (no `any`); remove when the generated type lands.
 */
interface MilestoneSelect {
  eq(column: string, value: string): MilestoneSelect;
  order(
    column: string,
    options: { ascending: boolean },
  ): MilestoneSelect & PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface MilestoneSingle {
  single(): PromiseLike<{ data: unknown; error: ErrorShape }>;
}
interface MilestoneInsert {
  select(columns: string): MilestoneSingle;
}
interface MilestoneUpdate {
  eq(column: string, value: string): { select(columns: string): MilestoneSingle };
}
interface MilestoneDelete {
  eq(column: string, value: string): PromiseLike<{ error: ErrorShape }>;
}
interface MilestoneTable {
  select(columns: string): MilestoneSelect;
  insert(values: Record<string, unknown>): MilestoneInsert;
  update(values: Record<string, unknown>): MilestoneUpdate;
  delete(): MilestoneDelete;
}
interface MilestonesClient {
  from(table: string): MilestoneTable;
}

const TABLE = 'grant_application_milestones';

const MILESTONE_COLUMNS =
  'id, nonprofit_id, application_id, title, description, due_date, owner_profile_id, status, source, work_item_id, sort_order, created_by, created_at, updated_at';

function asRows(data: unknown): GrantApplicationMilestone[] {
  return Array.isArray(data) ? (data as GrantApplicationMilestone[]) : [];
}

function asRow(data: unknown): GrantApplicationMilestone | null {
  return data && typeof data === 'object' ? (data as GrantApplicationMilestone) : null;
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

function client(): MilestonesClient {
  return api.supabase as unknown as MilestonesClient;
}

/**
 * Milestones for one application, ordered by `sort_order` then `due_date` (read
 * under RLS, org-membership scoped). Empty when signed out or no application id.
 */
export async function listMilestonesForApplication(
  applicationId: string,
): Promise<GrantMilestonesResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(MILESTONE_COLUMNS)
    .eq('application_id', applicationId)
    .order('sort_order', { ascending: true })
    .order('due_date', { ascending: true });
  return { data: asRows(res.data), error: res.error };
}

/**
 * Create one milestone under the user session. `created_by` is set to the
 * current `auth.uid()` (so the RLS insert policy passes) and `source` is always
 * 'human'. Returns an error without inserting when signed out.
 */
export async function createMilestone(
  input: CreateGrantMilestoneInput,
): Promise<GrantMilestoneResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: { message: 'Not signed in' } };
  const res = await client()
    .from(TABLE)
    .insert({
      nonprofit_id: input.nonprofit_id,
      application_id: input.application_id,
      title: input.title,
      description: input.description ?? null,
      due_date: input.due_date ?? null,
      owner_profile_id: input.owner_profile_id ?? null,
      sort_order: input.sort_order ?? 0,
      source: 'human',
      created_by: userId,
    })
    .select(MILESTONE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/**
 * Update the user-editable fields of one milestone (title, description, due
 * date, owner, status, sort order) under RLS. Returns an error without writing
 * when signed out.
 */
export async function updateMilestone(
  id: string,
  patch: UpdateGrantMilestonePatch,
): Promise<GrantMilestoneResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { data: null, error: { message: 'Not signed in' } };
  const values: Record<string, unknown> = {};
  if (patch.title !== undefined) values.title = patch.title;
  if (patch.description !== undefined) values.description = patch.description;
  if (patch.due_date !== undefined) values.due_date = patch.due_date;
  if (patch.owner_profile_id !== undefined) values.owner_profile_id = patch.owner_profile_id;
  if (patch.status !== undefined) values.status = patch.status;
  if (patch.sort_order !== undefined) values.sort_order = patch.sort_order;
  const res = await client()
    .from(TABLE)
    .update(values)
    .eq('id', id)
    .select(MILESTONE_COLUMNS)
    .single();
  return { data: asRow(res.data), error: res.error };
}

/** Delete one milestone under RLS. Returns an error without writing when signed out. */
export async function removeMilestone(id: string): Promise<GrantMilestoneDeleteResult> {
  const userId = await currentUserId();
  if (!userId || !id) return { error: { message: 'Not signed in' } };
  const res = await client().from(TABLE).delete().eq('id', id);
  return { error: res.error };
}

/**
 * All milestones for a nonprofit org (cross-application), ordered by due_date
 * ascending. Used by the Calendar Gantt view to build the cross-grant timeline.
 * Reads under RLS; org membership is enforced by the policy on `nonprofit_id`.
 */
export async function listMilestonesForNonprofit(
  nonprofitId: string,
): Promise<GrantMilestonesResult> {
  const userId = await currentUserId();
  if (!userId || !nonprofitId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(MILESTONE_COLUMNS)
    .eq('nonprofit_id', nonprofitId)
    .order('due_date', { ascending: true });
  return { data: asRows(res.data), error: res.error };
}

export const grantMilestonesApi = {
  listForApplication: listMilestonesForApplication,
  listForNonprofit: listMilestonesForNonprofit,
  create: createMilestone,
  update: updateMilestone,
  remove: removeMilestone,
};
