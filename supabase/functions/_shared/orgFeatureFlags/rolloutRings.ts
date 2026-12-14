import {
  EDGE_FEATURE_FLAGS,
  allEdgeFlagsOff,
  extractEdgeOrgFeatureFlagOverrides,
  type EdgeFeatureFlagKey,
  type EdgeOrgFeatureFlagState,
} from './registry.ts';

/**
 * Edge mirror of progressive rollout rings (D-2026-10-06a):
 *   - `ring_0`: internal/synthetic sandbox and dogfood organizations.
 *   - `ring_1`: opt-in design-partner canary organizations (assigned via cohort overrides).
 *   - `ring_2`: general availability and regulated customer organizations (fail-safe default).
 */
export const EDGE_ROLLOUT_RINGS = ['ring_0', 'ring_1', 'ring_2'] as const;

export type EdgeRolloutRing = (typeof EDGE_ROLLOUT_RINGS)[number];

/** Internal/synthetic sandbox and dogfood organizations assigned to `ring_0` by default. */
export const EDGE_RING_ZERO_NONPROFIT_IDS = [
  'mind-light-test-nonprofit',
  'horizons-nonprofit',
] as const;

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

const EDGE_RING_ZERO_SET: ReadonlySet<string> = new Set<string>(EDGE_RING_ZERO_NONPROFIT_IDS);

const EDGE_RING_RANK: Readonly<Record<EdgeRolloutRing, number>> = {
  ring_0: 0,
  ring_1: 1,
  ring_2: 2,
};

export function isEdgeRolloutRing(value: unknown): value is EdgeRolloutRing {
  return typeof value === 'string' && (EDGE_ROLLOUT_RINGS as readonly string[]).includes(value);
}

export function isEdgeRingIncludedInRollout(
  orgRing: EdgeRolloutRing,
  flagRolloutRing: EdgeRolloutRing,
): boolean {
  return EDGE_RING_RANK[orgRing] <= EDGE_RING_RANK[flagRolloutRing];
}

export function classifyEdgeOrgRolloutRing(
  nonprofitId: string | null | undefined,
  cohortOverrides?: Readonly<Record<string, EdgeRolloutRing>>,
): EdgeRolloutRing | null {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmed || trimmed === UNRESOLVED_WORKSPACE_ID) return null;

  if (cohortOverrides && Object.prototype.hasOwnProperty.call(cohortOverrides, trimmed)) {
    const override = cohortOverrides[trimmed];
    if (isEdgeRolloutRing(override)) return override;
  }

  if (EDGE_RING_ZERO_SET.has(trimmed)) return 'ring_0';
  return 'ring_2';
}

export function defaultEdgeFlagStateForRing(
  orgRing: EdgeRolloutRing | null,
): EdgeOrgFeatureFlagState {
  if (!orgRing || !isEdgeRolloutRing(orgRing)) return allEdgeFlagsOff();
  const state = {} as Record<EdgeFeatureFlagKey, boolean>;
  for (const flag of EDGE_FEATURE_FLAGS) {
    const explicitOnly = 'explicitOnly' in flag && flag.explicitOnly === true;
    state[flag.key] = explicitOnly ? false : isEdgeRingIncludedInRollout(orgRing, flag.rolloutRing);
  }
  return state;
}

export function resolveEdgeOrgFeatureFlagsForRing(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
  orgRing: EdgeRolloutRing | null,
): EdgeOrgFeatureFlagState {
  if (!orgRing || !isEdgeRolloutRing(orgRing)) return allEdgeFlagsOff();
  return {
    ...defaultEdgeFlagStateForRing(orgRing),
    ...extractEdgeOrgFeatureFlagOverrides(rows),
  };
}
