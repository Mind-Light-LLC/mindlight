/**
 * @module features/trail
 *
 * Trail: the signature read-only cross-pillar timeline. Import only via this
 * barrel (`@/features/trail`). No deep imports into the feature internals.
 *
 * Home (the converged workspace landing) consumes the model hook and the lane
 * accents through this barrel so it owns one aggregated query. The standalone
 * TrailView / TrailCommandBar surfaces were retired when Home absorbed the
 * timeline (2026-07); only the model + tokens remain live.
 */
export { useTrailModel, type TrailModel, type UseTrailModelOptions } from './hooks/useTrailModel';
export { TRAIL_LANE_ACCENT, TRAIL_LANE_LABEL } from './trailTokens';
export { TRAIL_LANE_ORDER } from './types';
export type {
  TrailFilters,
  TrailGraph,
  TrailLaneId,
  TrailLaneModel,
  TrailLineage,
  TrailNodeKind,
  TrailNodeModel,
  TrailThreadModel,
} from './types';
