import { api } from '../../client';

/**
 * Read side of the per-organization feature flag registry (D-2026-10-06a).
 *
 * `public.org_feature_flags` is RLS-on: a signed-in member reads the live rows of their own
 * organization, a platform admin reads any, anon reads nothing. This module never writes.
 * Flips go through `public.set_org_feature_flag`, platform operators only; see
 * docs/engineering/FEATURE_FLAGS.md.
 *
 * The table is not in the generated `Database` type until migration
 * 20261006170505_org_feature_flags is applied and `npm run types:supabase` runs, so the
 * client is viewed through the narrow structural interface below (one localized cast, no
 * `any`). Replace it with the generated row type when the types regenerate.
 *
 * Errors are returned, never thrown, and never turned into rows: the caller decides, and
 * every caller in this repo resolves an error to "all flags off".
 */

export interface OrgFeatureFlagRow {
  flag_key: string;
  enabled: boolean;
}

export interface OrgFeatureFlagsResult {
  data: OrgFeatureFlagRow[];
  error: Error | null;
}

interface DbResult {
  data: unknown;
  error: { message?: string } | null;
}
interface FlagQuery extends PromiseLike<DbResult> {
  eq(column: string, value: string): FlagQuery;
  is(column: string, value: null): FlagQuery;
  limit(count: number): FlagQuery;
}
interface FlagReadClient {
  from(table: string): { select(columns: string): FlagQuery };
}

/** Bounded read (query gate QH-01). The registry is tiny; this is a ceiling, not a page. */
const FLAG_ROW_CAP = 200;

function isFlagRow(value: unknown): value is OrgFeatureFlagRow {
  if (typeof value !== 'object' || value === null) return false;
  const row = value as Record<string, unknown>;
  return typeof row.flag_key === 'string' && typeof row.enabled === 'boolean';
}

/** The live flag rows of one organization, as the caller's RLS allows them. */
export async function listOrgFeatureFlags(nonprofitId: string): Promise<OrgFeatureFlagsResult> {
  if (!nonprofitId) return { data: [], error: null };
  const client = api.supabase as unknown as FlagReadClient;
  try {
    const { data, error } = await client
      .from('org_feature_flags')
      .select('flag_key, enabled')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .limit(FLAG_ROW_CAP);
    if (error) {
      return {
        data: [],
        error: new Error(error.message?.trim() || 'Feature flags failed to load'),
      };
    }
    if (!Array.isArray(data)) {
      return { data: [], error: new Error('Feature flags came back in an unexpected shape') };
    }
    return { data: data.filter(isFlagRow), error: null };
  } catch (caught) {
    return {
      data: [],
      error: caught instanceof Error ? caught : new Error('Feature flags failed to load'),
    };
  }
}
