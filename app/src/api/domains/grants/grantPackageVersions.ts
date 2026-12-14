import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '@/types/supabase';
import { api } from '../../client';
import {
  readPackageVersion,
  readPackageVersions,
  type PackageVersion,
} from './grantPackageVersions.types';

/**
 * Data module for grant package versions (`grant_package_versions`).
 *
 * Reads and writes go direct through the user-session client under RLS (org
 * membership scoped). There is NO service-role path here: every operation runs as
 * the signed-in user, so the table's two RLS policies (append-only: select and
 * insert, both gated by nonprofit_team membership) are the authority. A locked
 * version is immutable (no update, no delete). Nothing in this module reads tier,
 * payment, or partnership; the row carries no donor or PII. `locked_by` is stamped
 * from the session inside `lockVersion` (provenance, not trusted from the caller).
 *
 * The next version number is computed HERE from the existing rows via the pure,
 * self-contained `nextVersion` helper (max + 1, or 1 when there are none). The
 * caller precomputes the `package_hash` via the feature-side `computePackageHash`
 * and passes it in as a plain string, so this @api module stays free of any
 * `src/features` import (Rule 3: the data-contract direction is api -> feature, not
 * the reverse). The DB unique index on (application_id, version) is the final
 * authority; a concurrent collision surfaces as an insert error.
 */

export type { PackageVersion };
export { readPackageVersion, readPackageVersions };

export interface GrantPackageVersionsResult {
  data: PackageVersion[];
  error: { message: string } | null;
}

export interface GrantPackageVersionLockResult {
  data: PackageVersion | null;
  error: { message: string } | null;
}

/** Input the lock affordance carries; `locked_by` is stamped from the session. */
export interface LockVersionInput {
  application_id: string;
  nonprofit_id: string;
  package_hash: string;
  answers_snapshot?: Record<string, unknown> | null;
  approval_summary?: Record<string, unknown> | null;
}

const TABLE = 'grant_package_versions';

type VersionRow = Database['public']['Tables']['grant_package_versions']['Insert'];

const VERSION_COLUMNS =
  'id, application_id, version, package_hash, locked_by, locked_at, answers_snapshot, approval_summary, order_index, created_at';

/**
 * Next monotonic version for an application. Pure and self-contained (no feature
 * import): returns max(version) + 1 over the existing rows, or 1 when there are
 * none. Existing rows are already normalized, so every version is a finite
 * non-negative integer.
 */
function nextVersion(existing: readonly PackageVersion[]): number {
  let max = 0;
  for (const row of existing) {
    if (row.version > max) max = row.version;
  }
  return max + 1;
}

async function currentUserId(): Promise<string | null> {
  const auth = await api.supabase.auth.getUser();
  return auth.data.user?.id ?? null;
}

function client(): SupabaseClient<Database> {
  return api.supabase as SupabaseClient<Database>;
}

/**
 * Package versions for one application, ordered `version descending` so the history
 * is newest-first AT THE SOURCE (the panel does not re-sort). Read under RLS,
 * org-membership scoped. Rows are normalized through the tolerant reader so a
 * drifted or malformed row is dropped rather than surfaced. Empty when signed out
 * or no application id.
 */
export async function listVersionsForApplication(
  applicationId: string,
): Promise<GrantPackageVersionsResult> {
  const userId = await currentUserId();
  if (!userId || !applicationId) return { data: [], error: null };
  const res = await client()
    .from(TABLE)
    .select(VERSION_COLUMNS)
    .eq('application_id', applicationId)
    .order('version', { ascending: false });
  return { data: readPackageVersions(res.data), error: res.error };
}

/**
 * Lock one immutable version under the user session (RLS insert policy). Reads the
 * existing versions for the application, computes the next version number via
 * `nextVersion`, stamps `locked_by` from the current `auth.uid()`, inserts, and
 * returns the normalized inserted row via `.select().single()`. No-op returning
 * `{ data: null, error: null }` when signed out. A concurrent version collision is
 * rejected by the DB unique index and surfaces as `error` here.
 */
export async function lockVersion(input: LockVersionInput): Promise<GrantPackageVersionLockResult> {
  const userId = await currentUserId();
  if (!userId) return { data: null, error: null };

  const existing = await listVersionsForApplication(input.application_id);
  if (existing.error) return { data: null, error: existing.error };
  const version = nextVersion(existing.data);

  const values: VersionRow = {
    application_id: input.application_id,
    nonprofit_id: input.nonprofit_id,
    version,
    package_hash: input.package_hash,
    locked_by: userId,
    answers_snapshot: (input.answers_snapshot ?? null) as VersionRow['answers_snapshot'],
    approval_summary: (input.approval_summary ?? null) as VersionRow['approval_summary'],
    order_index: 0,
  };
  const res = await client().from(TABLE).insert(values).select(VERSION_COLUMNS).single();
  return { data: readPackageVersion(res.data), error: res.error };
}

export const grantPackageVersionsApi = {
  listForApplication: listVersionsForApplication,
  lockVersion,
};
