import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../../client';
import {
  readSubmission,
  readSubmissions,
  type Submission,
  type SubmissionInsert,
} from './grantSubmissions.types';

/**
 * Data module for grant submissions (`grant_submissions`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped, full CRUD). There is NO service-role path here: every
 * operation runs as the signed-in user, so the table's four RLS policies (select,
 * insert, update, delete, gated by nonprofit_team membership) are the authority.
 * Nothing in this module reads tier, payment, or partnership; the row carries no
 * donor or PII. `actor_id` is stamped from the session inside `recordSubmission`,
 * not trusted from the caller, mirroring how the audit module resolves the actor.
 */

export type { Submission, SubmissionInsert };
export { readSubmission, readSubmissions };

export interface GrantSubmissionsResult {
  data: Submission[];
  error: { message: string } | null;
}

export interface GrantSubmissionRecordResult {
  data: Submission | null;
  error: { message: string } | null;
}

const TABLE = 'grant_submissions';

type SubmissionRow = Database['public']['Tables']['grant_submissions']['Insert'];

const SUBMISSION_COLUMNS =
  'id, application_id, method, submitted_at, confirmation_number, package_hash, actor_id, order_index, created_at';

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Submissions for one application, ordered `submitted_at descending` then
 * `order_index descending` so the history is newest-first AT THE SOURCE (the panel
 * does not re-sort). Read under RLS, org-membership scoped. Rows are normalized
 * through the tolerant reader so a drifted or malformed row is dropped rather than
 * surfaced. Empty when signed out or no application id.
 */
export async function listSubmissionsForApplication(
  applicationId: string,
): Promise<GrantSubmissionsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(SUBMISSION_COLUMNS)
    .eq('application_id', applicationId)
    .order('submitted_at', { ascending: false })
    .order('order_index', { ascending: false });
  return { data: readSubmissions(res.data), error: res.error };
}

/**
 * Record one submission under the user session (RLS insert policy). `actor_id` is
 * stamped from the current `auth.uid()` (provenance, not trusted from the caller);
 * `submitted_at` is DB-defaulted when omitted. No-op returning `{ data: null,
 * error: null }` when signed out. Returns the normalized inserted row via
 * `.select().single()`.
 */
export async function recordSubmission(
  row: SubmissionInsert,
): Promise<GrantSubmissionRecordResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: null };
  const values: SubmissionRow = {
    application_id: row.application_id,
    nonprofit_id: row.nonprofit_id,
    method: row.method,
    confirmation_number: row.confirmation_number ?? null,
    package_hash: row.package_hash,
    actor_id: userId,
    order_index: row.order_index ?? 0,
  };
  if (row.submitted_at) values.submitted_at = row.submitted_at;
  const res = await client().from(TABLE).insert(values).select(SUBMISSION_COLUMNS).single();
  return { data: readSubmission(res.data), error: res.error };
}

export const grantSubmissions = {
  listForApplication: listSubmissionsForApplication,
  record: recordSubmission,
};
