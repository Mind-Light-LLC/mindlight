import {
  FEATURE_FLAGS,
  allFlagsOff,
  extractOrgFeatureFlagOverrides,
  type FeatureFlagDefinition,
  type FeatureFlagKey,
  type OrgFeatureFlagState,
} from './registry';

/**
 * Progressive rollout rings (D-2026-10-06a):
 *   - `ring_0`: internal/synthetic sandbox and dogfood organizations.
 *   - `ring_1`: opt-in design-partner canary organizations (assigned via cohort overrides).
 *   - `ring_2`: general availability and regulated customer organizations (fail-safe default).
 */
export const ROLLOUT_RINGS = ['ring_0', 'ring_1', 'ring_2'] as const;

export type RolloutRing = (typeof ROLLOUT_RINGS)[number];

/** Internal/synthetic sandbox and dogfood organizations assigned to `ring_0` by default. */
export const RING_ZERO_NONPROFIT_IDS = ['mind-light-test-nonprofit', 'horizons-nonprofit'] as const;

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

const RING_ZERO_SET: ReadonlySet<string> = new Set<string>(RING_ZERO_NONPROFIT_IDS);

const RING_RANK: Readonly<Record<RolloutRing, number>> = {
  ring_0: 0,
  ring_1: 1,
  ring_2: 2,
};

export function isRolloutRing(value: unknown): value is RolloutRing {
  return typeof value === 'string' && (ROLLOUT_RINGS as readonly string[]).includes(value);
}

/**
 * True when an organization in `orgRing` receives a flag rolled out to `flagRolloutRing`.
 * A flag at `ring_0` is on in `ring_0` only; `ring_1` is on in `ring_0` and `ring_1`;
 * `ring_2` is on in `ring_0`, `ring_1`, and `ring_2`.
 */
export function isRingIncludedInRollout(
  orgRing: RolloutRing,
  flagRolloutRing: RolloutRing,
): boolean {
  return RING_RANK[orgRing] <= RING_RANK[flagRolloutRing];
}

/**
 * Classify a nonprofit ID into its progressive rollout ring (`ring_0`, `ring_1`, or `ring_2`),
 * or `null` when the workspace has no resolved organization. Unknown resolved organizations
 * fail safe to `ring_2` (customer general availability).
 */
export function classifyOrgRolloutRing(
  nonprofitId: string | null | undefined,
  cohortOverrides?: Readonly<Record<string, RolloutRing>>,
): RolloutRing | null {
  const trimmed = typeof nonprofitId === 'string' ? nonprofitId.trim() : '';
  if (!trimmed || trimmed === UNRESOLVED_WORKSPACE_ID) return null;

  if (cohortOverrides && Object.prototype.hasOwnProperty.call(cohortOverrides, trimmed)) {
    const override = cohortOverrides[trimmed];
    if (isRolloutRing(override)) return override;
  }

  if (RING_ZERO_SET.has(trimmed)) return 'ring_0';
  return 'ring_2';
}

/**
 * Default flag state for an organization in `orgRing` before per-org DB overrides are applied.
 * Consent-gated flags (`explicitOnly: true`) never auto-enable from a rollout ring.
 */
export function defaultFlagStateForRing(orgRing: RolloutRing | null): OrgFeatureFlagState {
  if (!orgRing || !isRolloutRing(orgRing)) return allFlagsOff();
  const state = {} as Record<FeatureFlagKey, boolean>;
  for (const flag of FEATURE_FLAGS) {
    const def: FeatureFlagDefinition = flag;
    state[flag.key] =
      def.explicitOnly === true ? false : isRingIncludedInRollout(orgRing, def.rolloutRing);
  }
  return state;
}

/**
 * Resolve stored `public.org_feature_flags` rows for an organization in `orgRing`:
 *   1. Missing/unresolved ring (`null`) resolves every flag OFF (`allFlagsOff()`).
 *   2. Explicit `enabled === false` row ALWAYS wins as a kill switch in every ring.
 *   3. Explicit `enabled === true` row ALWAYS enables the flag for that organization.
 *   4. `explicitOnly: true` flags resolve `false` unless an explicit `enabled === true` row exists.
 *   5. Otherwise resolves `isRingIncludedInRollout(orgRing, flag.rolloutRing)`.
 */
export function resolveOrgFeatureFlagsForRing(
  rows: ReadonlyArray<{ flag_key: unknown; enabled: unknown }> | null | undefined,
  orgRing: RolloutRing | null,
): OrgFeatureFlagState {
  if (!orgRing || !isRolloutRing(orgRing)) return allFlagsOff();
  return {
    ...defaultFlagStateForRing(orgRing),
    ...extractOrgFeatureFlagOverrides(rows),
  };
}
