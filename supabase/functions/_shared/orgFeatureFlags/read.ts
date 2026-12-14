import {
  allEdgeFlagsOff,
  resolveEdgeOrgFeatureFlags,
  type EdgeFeatureFlagKey,
  type EdgeOrgFeatureFlagState,
} from './registry.ts';
import {
  classifyEdgeOrgRolloutRing,
  resolveEdgeOrgFeatureFlagsForRing,
  type EdgeRolloutRing,
} from './rolloutRings.ts';

/**
 * Edge read path for per-organization feature flags (D-2026-10-06a).
 *
 * FAIL CLOSED ON READ FAILURE: an empty organization id, a database error, an unexpected
 * shape, or a thrown error resolves every flag OFF (`allEdgeFlagsOff()`). When the read
 * succeeds (`failure === null`), rollout flags resolve ON unless an explicit `enabled = false`
 * row exists, while `phil.training_consent` remains OFF unless an explicit `enabled = true`
 * row exists.
 *
 * Which client to pass:
 *   - the caller's user-JWT client: RLS returns rows only for an organization the caller
 *     belongs to, so a forged nonprofitId reads all-off rather than another org's flags;
 *   - the service-role client: reads any organization, so the handler must already have
 *     resolved nonprofitId from the session (never from the request body or model output).
 *
 * The client is typed structurally so a real SupabaseClient is assignable without a cast
 * (same approach as assertNonprofitMembership.ts).
 */

interface FlagReadResult {
  data: unknown;
  error: { message?: string } | null;
}

interface FlagQuery extends PromiseLike<FlagReadResult> {
  eq: (column: string, value: string) => FlagQuery;
  is: (column: string, value: null) => FlagQuery;
  limit: (count: number) => FlagQuery;
}

export interface OrgFeatureFlagReadClient {
  from: (table: string) => { select: (columns: string) => FlagQuery };
}

export interface OrgFeatureFlagSnapshot {
  flags: EdgeOrgFeatureFlagState;
  /** Why every flag reads off, when the read itself did not succeed. */
  failure: string | null;
}

export interface ReadOrgFeatureFlagsForRingOptions {
  readonly cohortOverrides?: Readonly<Record<string, EdgeRolloutRing>>;
}

export interface OrgFeatureFlagRingSnapshot extends OrgFeatureFlagSnapshot {
  readonly ring: EdgeRolloutRing | null;
}

const FLAG_ROW_CAP = 200;

async function queryOrgFeatureFlagRows(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
): Promise<
  | { ok: true; rows: Array<{ flag_key: unknown; enabled: unknown }> }
  | { ok: false; failure: string }
> {
  try {
    const { data, error } = await client
      .from('org_feature_flags')
      .select('flag_key, enabled')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .limit(FLAG_ROW_CAP);
    if (error) {
      return { ok: false, failure: error.message || 'flag read failed' };
    }
    if (!Array.isArray(data)) {
      return { ok: false, failure: 'unexpected shape' };
    }
    const rows = data.filter(
      (row): row is { flag_key: unknown; enabled: unknown } =>
        typeof row === 'object' && row !== null,
    );
    return { ok: true, rows };
  } catch (caught) {
    return {
      ok: false,
      failure: caught instanceof Error ? caught.message : 'flag read failed',
    };
  }
}

export async function readOrgFeatureFlags(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
): Promise<OrgFeatureFlagSnapshot> {
  if (!nonprofitId) return { flags: allEdgeFlagsOff(), failure: 'no organization' };
  const result = await queryOrgFeatureFlagRows(client, nonprofitId);
  if (!result.ok) {
    return { flags: allEdgeFlagsOff(), failure: result.failure };
  }
  return { flags: resolveEdgeOrgFeatureFlags(result.rows), failure: null };
}

/**
 * Ring-aware Edge flag reader (`ring_0 -> ring_1 -> ring_2`).
 * Fails closed to `allEdgeFlagsOff()` when `nonprofitId` has no resolved ring or when the
 * database read fails, and otherwise resolves stored overrides over the organization's ring.
 */
export async function readOrgFeatureFlagsForRing(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
  options?: ReadOrgFeatureFlagsForRingOptions,
): Promise<OrgFeatureFlagRingSnapshot> {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  const ring = classifyEdgeOrgRolloutRing(trimmed, options?.cohortOverrides);
  if (!ring) {
    return { flags: allEdgeFlagsOff(), ring: null, failure: 'no organization' };
  }
  const result = await queryOrgFeatureFlagRows(client, trimmed);
  if (!result.ok) {
    return { flags: allEdgeFlagsOff(), ring, failure: result.failure };
  }
  return {
    flags: resolveEdgeOrgFeatureFlagsForRing(result.rows, ring),
    ring,
    failure: null,
  };
}

/** One flag for one organization (`ring_2` customer resolution). OFF unless positively on. */
export async function isOrgFeatureEnabled(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
  key: EdgeFeatureFlagKey,
): Promise<boolean> {
  const snapshot = await readOrgFeatureFlags(client, nonprofitId);
  return snapshot.flags[key] === true;
}

/** One flag for one organization using progressive rollout ring resolution. */
export async function isOrgFeatureEnabledForRing(
  client: OrgFeatureFlagReadClient,
  nonprofitId: string,
  key: EdgeFeatureFlagKey,
  options?: ReadOrgFeatureFlagsForRingOptions,
): Promise<boolean> {
  const snapshot = await readOrgFeatureFlagsForRing(client, nonprofitId, options);
  return snapshot.flags[key] === true;
}
