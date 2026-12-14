/**
 * @module features/map
 */
export { default as DiscoveryMapShell } from './DiscoveryMapShell';
export { DiscoveryMapWorkspaceView } from './views/DiscoveryMapWorkspaceView/DiscoveryMapWorkspaceView';
/**
 * The sub-tab catalog, exported so `workspaceRegistry.navigable.test.ts` can
 * hold every `discovery-map:<subTab>` Phil target to a tab this body renders.
 */
export { DISCOVERY_MAP_TAB_GROUPS } from './views/DiscoveryMapWorkspaceView/discoveryMapTabGroups';
export { DiscoveryMapBackdrop } from './components/DiscoveryMapBackdrop';
export { TrustGlanceChips } from './components/TrustGlanceChips';
export { useDiscoveryMapModel } from './hooks/useDiscoveryMapModel';
export { usePublicMapFeed } from './hooks/usePublicMapFeed';
export type { DiscoveryMapModel, DiscoveryFlyTo } from './hooks/useDiscoveryMapModel';

// Voice / agent control surface: drive the map from outside the feature.
export {
  dispatchMapUiAction,
  subscribeMapUiAction,
  MAP_UI_ACTION_EVENT,
} from './utils/mapUiActionBus';
export type { MapUiAction } from './utils/mapUiActionBus';
export { geocodePlace } from './utils/geocoding';
export type { GeocodeResult } from './utils/geocoding';
export type {
  DiscoveryDensityTier,
  DiscoveryMapMode,
  DiscoveryMapMode2,
  DiscoveryMapItemType,
  DiscoveryNonprofit,
} from './types';

export {
  DISCOVERY_GLOBAL_TIER_MAP_HINT,
  DISCOVERY_US_COVERAGE_HERO_HINT,
  DISCOVERY_US_COVERAGE_MAP_HINT,
  DISCOVERY_WORLDWIDE_HERO_HINT,
  discoveryHeroCoverageHint,
  discoveryMapCoverageHint,
} from './discoveryCoverageCopy';

export {
  MARKER_OUTER_DIAMETER_PX,
  MIN_MARKER_CENTER_DISTANCE_PX,
  MIN_MARKER_GAP_PX,
} from './utils/discoveryMapManifest';

/**
 * The category catalog, published so surfaces OUTSIDE the map can wear the same
 * color and glyph a marker does.
 *
 * The public profile is the first such consumer: a visitor who clicks a teal
 * Civil Rights coin should meet a teal Civil Rights pill on the listing, and the
 * only way to guarantee that is for both to read one catalog. The map rules
 * forbid hardcoding a category hex in a component, and until now the lookup that
 * satisfies that rule was unreachable from outside `src/features/map` without a
 * deep import, which is forbidden too. Exporting it here is what makes both
 * rules satisfiable at once.
 */
export {
  DISCOVERY_CATEGORY_CATALOG,
  DISCOVERY_CATEGORY_FALLBACK_COLOR,
  getCategoryEntry,
  getDiscoveryCategoryColor,
  getPrimaryCategory,
} from './utils/categoryCatalog';
export type { DiscoveryCategoryEntry } from './utils/categoryCatalog';
