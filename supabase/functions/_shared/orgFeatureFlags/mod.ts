/** Per-organization feature flags for Edge handlers (D-2026-10-06a). */
export {
  EDGE_FEATURE_FLAGS,
  allEdgeFlagsOff,
  defaultEdgeFlagState,
  extractEdgeOrgFeatureFlagOverrides,
  isEdgeFeatureFlagKey,
  resolveEdgeOrgFeatureFlags,
} from './registry.ts';
export type {
  EdgeFeatureFlagDefinition,
  EdgeFeatureFlagKey,
  EdgeOrgFeatureFlagOverrides,
  EdgeOrgFeatureFlagState,
} from './registry.ts';
export {
  EDGE_RING_ZERO_NONPROFIT_IDS,
  EDGE_ROLLOUT_RINGS,
  classifyEdgeOrgRolloutRing,
  defaultEdgeFlagStateForRing,
  isEdgeRingIncludedInRollout,
  isEdgeRolloutRing,
  resolveEdgeOrgFeatureFlagsForRing,
} from './rolloutRings.ts';
export type { EdgeRolloutRing } from './rolloutRings.ts';
export {
  isOrgFeatureEnabled,
  isOrgFeatureEnabledForRing,
  readOrgFeatureFlags,
  readOrgFeatureFlagsForRing,
} from './read.ts';
export type {
  OrgFeatureFlagReadClient,
  OrgFeatureFlagRingSnapshot,
  OrgFeatureFlagSnapshot,
  ReadOrgFeatureFlagsForRingOptions,
} from './read.ts';
