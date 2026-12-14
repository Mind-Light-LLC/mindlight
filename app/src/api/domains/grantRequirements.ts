import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../client';
import {
  readExtractedRequirements,
  type ExtractedRequirement,
  type ExtractedRequirementInsert,
} from './grantRequirements.types';

/**
 * Data module for grant extracted requirements (`grant_extracted_requirements`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's four RLS policies (read/insert/update/delete,
 * all gated by nonprofit_team membership) are the authority. The rows are written by
 * the same client-side intake flow that already writes match_reasons and
 * eligibility_trail; nothing in this module reads tier, payment, or partnership.
 */

export type { ExtractedRequirement, ExtractedRequirementInsert };

export interface GrantRequirementsResult {
  data: ExtractedRequirement[];
  error: { message: string } | null;
}

export interface GrantRequirementsWriteResult {
  error: { message: string } | null;
}

const TABLE = 'grant_extracted_requirements';

const REQUIREMENT_COLUMNS =
  'id, application_id, nonprofit_id, kind, label, value, citation, confidence, source, model_version, order_index, created_at';

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Extracted requirements for one application, ordered by `kind` then `order_index`
 * (read under RLS, org-membership scoped). Rows are normalized through the tolerant
 * reader so a drifted or malformed row is dropped rather than surfaced. Empty when
 * signed out or no application id.
 */
export async function listRequirementsForApplication(
  applicationId: string,
): Promise<GrantRequirementsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(REQUIREMENT_COLUMNS)
    .eq('application_id', applicationId)
    .order('kind', { ascending: true })
    .order('order_index', { ascending: true });
  return { data: readExtractedRequirements(res.data), error: res.error };
}

/**
 * Insert the normalized requirement rows under the user session (RLS insert policy).
 * No-op (returns `{ error: null }`) on an empty array or when signed out. Callers
 * that want a re-parse to replace rather than accumulate should delete first via
 * `deleteRequirementsForApplication`.
 */
export async function bulkInsertRequirements(
  rows: ExtractedRequirementInsert[],
): Promise<GrantRequirementsWriteResult> {
  if (rows.length === 0) return { error: null };
  const userId = await currentUserId();
  if (!userId) return { error: null };
  const res = await client().from(TABLE).insert(rows);
  return { error: res.error };
}

/**
 * Delete every requirement row for one application under RLS. Used inside the same
 * intake write so a re-parse replaces rather than duplicates. No-op when signed out
 * or no application id.
 */
export async function deleteRequirementsForApplication(
  applicationId: string,
): Promise<GrantRequirementsWriteResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { error: null };
  const res = await client().from(TABLE).delete().eq('application_id', applicationId);
  return { error: res.error };
}

export const grantRequirementsApi = {
  listForApplication: listRequirementsForApplication,
  bulkInsert: bulkInsertRequirements,
  deleteForApplication: deleteRequirementsForApplication,
};
