import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import { getNonprofitLatLng } from '../utils';
import { calculateMLII } from '@utils/ranking';
import type {
  DiscoveryCategoryShare,
  DiscoveryClusterIndex,
  DiscoveryRenderUnit,
} from './discoveryClustering';
import {
  layoutMarkersWithCollision,
  quantizeCollisionAnchor,
  type CollisionCandidate,
  type ScreenPoint,
} from './discoveryMarkerCollision';
import { layoutZoomBucket, type DiscoveryMarkerDisplayCoord } from './discoveryMapMarkers';
import { clusterFlightTarget, type ClusterFlightTarget } from './clusterFlight';

/**
 * Whole-world query bbox (clamped to Web Mercator's band). The cluster index is asked
 * for every render unit, not just the on-screen ones, so off-viewport padding pins and
 * pins just past the edge stay mounted exactly as they did pre-clustering.
 */
export const DISCOVERY_CLUSTER_WORLD_BBOX: [number, number, number, number] = [-180, -85, 180, 85];

/** A cluster coin to mount: dominant member's face + "+N" badge at the true centroid. */
export type DiscoveryClusterMarker = {
  /** Stable synthetic id (`cluster:<n>`) for marker diffing. */
  id: string;
  clusterId: number;
  count: number;
  dominant: DiscoveryNonprofit;
  mixedCategory: boolean;
  categoryShares: DiscoveryCategoryShare[];
  /** Zoom at which this cluster splits; the floor of the tap flight below. */
  expansionZoom: number;
  /** Where a tap flies: every member framed, or the centroid when they share one point. */
  flight: ClusterFlightTarget;
  display: DiscoveryMarkerDisplayCoord;
};

export type ClusteredMarkerLayout = {
  /** Singleton orgs (same shape the incremental pin hook consumes). */
  points: Map<string, DiscoveryMarkerDisplayCoord>;
  clusters: DiscoveryClusterMarker[];
};

/** Minimal Mapbox surface the layout needs — kept narrow so tests can stub it. */
export type ClusterLayoutMapLike = {
  project(lngLat: [number, number]): { x: number; y: number };
  getZoom(): number;
  getCenter(): { lng: number; lat: number };
};

/** Reuse prior offsets between passes so relayouts do not reshuffle stable units. */
const stickyUnitOffsets = new Map<string, ScreenPoint>();

type UnitEntry = {
  id: string;
  unit: DiscoveryRenderUnit;
  lng: number;
  lat: number;
  priority: number;
};

function unitEntries(units: DiscoveryRenderUnit[], now: number): UnitEntry[] {
  const entries: UnitEntry[] = [];
  for (const unit of units) {
    if (unit.kind === 'cluster') {
      // Clusters outrank singletons for collision slots: each represents `count` orgs.
      entries.push({
        id: unit.id,
        unit,
        lng: unit.lng,
        lat: unit.lat,
        priority: 1_000_000 + unit.count,
      });
      continue;
    }
    const np = unit.nonprofit;
    if (!np.id) continue;
    const coords = getNonprofitLatLng(np);
    if (!coords) continue;
    entries.push({
      id: np.id,
      unit,
      lng: coords.lng,
      lat: coords.lat,
      priority: calculateMLII(np, now),
    });
  }
  return entries.sort((a, b) => b.priority - a.priority || a.id.localeCompare(b.id));
}

function toDisplay(entry: UnitEntry, dx: number, dy: number): DiscoveryMarkerDisplayCoord {
  return {
    lng: entry.lng,
    lat: entry.lat,
    offsetPx: { x: dx, y: dy },
    offset: dx !== 0 || dy !== 0,
  };
}

/**
 * Cluster-aware marker layout. The cluster index has already absorbed overlapping orgs
 * into centroid-anchored groups for this zoom, so the collision pass only polishes small
 * residual overlaps within the ground-truth nudge budget. Units the budget cannot fit are
 * NEVER dropped: they render at their true anchor with zero offset. Every org fed to the
 * index therefore ends the layout either accurately placed or counted in a visible
 * cluster — the two-system reconciliation the anchor-truth contract requires.
 */
export function layoutClusteredDisplayCoords(
  map: ClusterLayoutMapLike,
  index: DiscoveryClusterIndex,
  tier: DiscoveryDensityTier,
  options?: { pinnedPoints?: DiscoveryNonprofit[]; now?: number },
): ClusteredMarkerLayout {
  const zoom = map.getZoom();
  const clusterZoom = Math.max(0, Math.floor(zoom));
  const units = index.getRenderUnits(DISCOVERY_CLUSTER_WORLD_BBOX, clusterZoom);
  const now = options?.now ?? Date.now();

  const entries = unitEntries(units, now);
  const preserveAtAnchor: string[] = [];
  for (const pinned of options?.pinnedPoints ?? []) {
    if (!pinned.id || entries.some((e) => e.id === pinned.id)) continue;
    const coords = getNonprofitLatLng(pinned);
    if (!coords) continue;
    entries.unshift({
      id: pinned.id,
      unit: { kind: 'point', nonprofit: pinned },
      lng: coords.lng,
      lat: coords.lat,
      priority: Number.POSITIVE_INFINITY,
    });
    preserveAtAnchor.push(pinned.id);
  }

  const byId = new Map(entries.map((e) => [e.id, e]));
  const candidates: CollisionCandidate[] = entries.map((e) => {
    const point = map.project([e.lng, e.lat]);
    return { id: e.id, anchor: quantizeCollisionAnchor({ x: point.x, y: point.y }) };
  });
  const anchorById = new Map(candidates.map((c) => [c.id, c.anchor]));

  const { placed, deferredIds } = layoutMarkersWithCollision(
    candidates,
    layoutZoomBucket(zoom),
    tier,
    {
      preserveAtAnchor,
      stickyOffsets: stickyUnitOffsets,
      latitudeDeg: map.getCenter().lat,
    },
  );

  const points = new Map<string, DiscoveryMarkerDisplayCoord>();
  const clusters: DiscoveryClusterMarker[] = [];
  const nextSticky = new Map<string, ScreenPoint>();

  const commit = (id: string, dx: number, dy: number) => {
    const entry = byId.get(id);
    if (!entry) return;
    if (dx !== 0 || dy !== 0) nextSticky.set(id, { x: dx, y: dy });
    if (entry.unit.kind === 'cluster') {
      const expansionZoom = index.getExpansionZoom(entry.unit.clusterId);
      clusters.push({
        id: entry.unit.id,
        clusterId: entry.unit.clusterId,
        count: entry.unit.count,
        dominant: entry.unit.dominant,
        mixedCategory: entry.unit.mixedCategory,
        categoryShares: entry.unit.categoryShares,
        expansionZoom,
        flight: clusterFlightTarget(
          index.getLeafNonprofits(entry.unit.clusterId, Number.POSITIVE_INFINITY),
          [entry.lng, entry.lat],
          expansionZoom,
        ),
        display: toDisplay(entry, dx, dy),
      });
      return;
    }
    points.set(id, toDisplay(entry, dx, dy));
  };

  for (const p of placed) {
    const anchor = anchorById.get(p.id);
    commit(p.id, anchor ? p.screen.x - anchor.x : 0, anchor ? p.screen.y - anchor.y : 0);
  }
  // Over-budget units re-anchor at true coords (slight overlap beats drift or a dropped org).
  for (const id of deferredIds) commit(id, 0, 0);

  stickyUnitOffsets.clear();
  for (const [key, val] of nextSticky) stickyUnitOffsets.set(key, val);

  return { points, clusters };
}
