/**
 * World Lens barrel: the five verbs and the seams they read through.
 *
 * `WORLD_LENS_CAPABILITIES` is spread into `CAPABILITY_CATALOG`; the sources
 * are configured once at boot by whichever Edge function serves the map, and
 * by tests.
 */

export { WORLD_INDICATOR_CAPABILITIES } from './indicatorCapabilities.ts';
export { WORLD_PLACE_CAPABILITIES } from './placeCapabilities.ts';
export { COUNTRY_BOUNDS_SOURCE, countryPlaceIndex, countryPlaces } from './places/countryPlaces.ts';
export { NONPROFITS_BY_COUNTRY } from './presence.ts';
export { ensureWorldLens, worldLensBootState } from './boot.ts';
export { INDICATOR_CATALOG, bindingFor } from './indicatorCatalog.ts';
export type { IndicatorBinding } from './indicatorCatalog.ts';
export {
  EMPTY_PLACE_INDEX,
  EMPTY_PRESENCE,
  configureWorldLensSources,
  placeIndexFrom,
  resetWorldLensSources,
  worldLensSources,
} from './sources.ts';
export type {
  IndicatorQuery,
  OrgGeometry,
  OrgPresenceSource,
  PresenceQuery,
  WorkingOrg,
  WorldIndicatorSource,
  WorldLensSources,
  WorldPlaceIndex,
} from './sources.ts';

import type { Capability } from '../types.ts';
import { WORLD_INDICATOR_CAPABILITIES } from './indicatorCapabilities.ts';
import { WORLD_PLACE_CAPABILITIES } from './placeCapabilities.ts';

export const WORLD_LENS_CAPABILITY_NAMES = Object.freeze([
  'world_indicator',
  'world_rank',
  'world_places_where',
  'world_who_works_here',
  'map_focus',
] as const);

export const WORLD_LENS_CAPABILITIES: readonly Capability[] = Object.freeze([
  ...WORLD_INDICATOR_CAPABILITIES,
  ...WORLD_PLACE_CAPABILITIES,
]);
