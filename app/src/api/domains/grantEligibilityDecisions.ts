import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../client';
import {
  readEligibilityDecisions,
  type EligibilityDecision,
  type EligibilityDecisionInsert,
} from './grantEligibilityDecisions.types';

/**
 * Data module for grant eligibility decisions (`grant_eligibility_decisions`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's four RLS policies (read/insert/update/delete,
 * all gated by nonprofit_team membership) are the authority. The rows are written
 * by the same client-side intake flow that already writes match_reasons,
 * eligibility_trail, and extracted requirements; nothing in this module reads
 * tier, payment, or partnership.
 */

export type { EligibilityDecision, EligibilityDecisionInsert };

export interface GrantEligibilityDecisionsResult {
  data: EligibilityDecision[];
  error: { message: string } | null;
}

export interface GrantEligibilityDecisionsWriteResult {
  error: { message: string } | null;
}

const TABLE = 'grant_eligibility_decisions';

const DECISION_COLUMNS =
  'id, application_id, nonprofit_id, criterion_label, status, method, reason, citation, field_refs, order_index, created_at';

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Eligibility decisions for one application, ordered by `order_index ascending`
 * (read under RLS, org-membership scoped). Rows are normalized through the
 * tolerant reader so a drifted or malformed row is dropped rather than surfaced.
 * Empty when signed out or no application id.
 */
export async function listDecisionsForApplication(
  applicationId: string,
): Promise<GrantEligibilityDecisionsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(DECISION_COLUMNS)
    .eq('application_id', applicationId)
    .order('order_index', { ascending: true });
  return { data: readEligibilityDecisions(res.data), error: res.error };
}

/**
 * Insert the normalized decision rows under the user session (RLS insert policy).
 * No-op (returns `{ error: null }`) on an empty array or when signed out. Callers
 * that want a re-parse to replace rather than accumulate should delete first via
 * `deleteDecisionsForApplication`.
 */
export async function bulkInsertDecisions(
  rows: EligibilityDecisionInsert[],
): Promise<GrantEligibilityDecisionsWriteResult> {
  if (rows.length === 0) return { error: null };
  const userId = await currentUserId();
  if (!userId) return { error: null };
  const res = await client().from(TABLE).insert(rows);
  return { error: res.error };
}

/**
 * Delete every decision row for one application under RLS. Used inside the same
 * intake write so a re-parse replaces rather than duplicates. No-op when signed
 * out or no application id.
 */
export async function deleteDecisionsForApplication(
  applicationId: string,
): Promise<GrantEligibilityDecisionsWriteResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { error: null };
  const res = await client().from(TABLE).delete().eq('application_id', applicationId);
  return { error: res.error };
}

export const grantEligibilityDecisionsApi = {
  listForApplication: listDecisionsForApplication,
  bulkInsert: bulkInsertDecisions,
  deleteForApplication: deleteDecisionsForApplication,
};
