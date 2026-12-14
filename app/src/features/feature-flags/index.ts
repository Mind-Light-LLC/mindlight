/**
 * Per-organization feature flags (D-2026-10-06a): the registry of which flags exist,
 * progressive rollout ring resolution (`ring_0 -> ring_1 -> ring_2`), and the web read path.
 * Import only through this barrel. See docs/engineering/FEATURE_FLAGS.md.
 */

export {
  FEATURE_FLAGS,
  FEATURE_FLAG_KEY_PATTERN,
  allFlagsOff,
  defaultFlagState,
  extractOrgFeatureFlagOverrides,
  getFeatureFlagDefinition,
  isFeatureFlagKey,
  resolveOrgFeatureFlags,
} from './registry';
export type {
  FeatureFlagDefinition,
  FeatureFlagKey,
  FeatureFlagOwner,
  OrgFeatureFlagOverrides,
  OrgFeatureFlagState,
} from './registry';
export {
  RING_ZERO_NONPROFIT_IDS,
  ROLLOUT_RINGS,
  classifyOrgRolloutRing,
  defaultFlagStateForRing,
  isRingIncludedInRollout,
  isRolloutRing,
  resolveOrgFeatureFlagsForRing,
} from './rolloutRings';
export type { RolloutRing } from './rolloutRings';
export { useOrgFeatureFlag, useOrgFeatureFlags } from './hooks/useOrgFeatureFlags';
export type { OrgFeatureFlagsState } from './hooks/useOrgFeatureFlags';
export { useInternalFlagPreview } from './hooks/useInternalFlagPreview';
export type { InternalFlagPreviewState } from './hooks/useInternalFlagPreview';
export {
  EMPTY_INTERNAL_PREVIEW_OVERRIDES,
  INTERNAL_PREVIEW_STORAGE_KEY,
  INTERNAL_PREVIEW_WILDCARD_KEY,
  clearInternalPreviewOverrides,
  isInternalMindlightEmail,
  readInternalPreviewOverrides,
  resolveEffectiveOrgFlag,
  setInternalPreviewOverride,
} from './internalPreview';
export type { InternalPreviewOverrides, ResolveEffectiveOrgFlagParams } from './internalPreview';
