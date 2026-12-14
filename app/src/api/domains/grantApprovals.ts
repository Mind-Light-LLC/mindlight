import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../client';
import {
  readApprovalEvents,
  type ApprovalEvent,
  type ApprovalEventInsert,
} from './grantApprovals.types';

/**
 * Data module for grant approval events (`grant_approval_events`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's two RLS policies (append-only: select and
 * insert, both gated by nonprofit_team membership) are the authority. Nothing in
 * this module reads tier, payment, or partnership.
 */

export type { ApprovalEvent, ApprovalEventInsert };

export interface GrantApprovalsResult {
  data: ApprovalEvent[];
  error: { message: string } | null;
}

export interface GrantApprovalsWriteResult {
  error: { message: string } | null;
}

const TABLE = 'grant_approval_events';

const APPROVAL_COLUMNS =
  'id, application_id, nonprofit_id, reviewer_role, decision, note, actor_id, order_index, created_at';

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Approval events for one application, ordered by `created_at ascending` then
 * `order_index ascending` (read under RLS, org-membership scoped). Rows are
 * normalized through the tolerant reader so a drifted or malformed row is dropped
 * rather than surfaced. Empty when signed out or no application id.
 */
export async function listApprovalsForApplication(
  applicationId: string,
): Promise<GrantApprovalsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(APPROVAL_COLUMNS)
    .eq('application_id', applicationId)
    .order('created_at', { ascending: true })
    .order('order_index', { ascending: true });
  return { data: readApprovalEvents(res.data), error: res.error };
}

/**
 * Append one approval event under the user session (RLS insert policy). The log is
 * append-only, so there is no update or delete counterpart. No-op (returns
 * `{ error: null }`) when signed out.
 */
export async function recordApprovalEvent(
  row: ApprovalEventInsert,
): Promise<GrantApprovalsWriteResult> {
  const userId = await currentUserId();
  if (!userId) return { error: null };
  const res = await client().from(TABLE).insert([row]);
  return { error: res.error };
}

export const grantApprovalsApi = {
  listForApplication: listApprovalsForApplication,
  recordEvent: recordApprovalEvent,
};
