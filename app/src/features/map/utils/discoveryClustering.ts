import Supercluster from 'supercluster';
import type { DiscoveryNonprofit } from '../types';
import { getNonprofitLatLng } from '../utils';
import { calculateMLII } from '@utils/ranking';
import {
  DISCOVERY_CLUSTER_MAX_ZOOM,
  DISCOVERY_CLUSTER_MIN_POINTS,
  DISCOVERY_CLUSTER_RADIUS_PX,
} from './discoveryMapManifest';

/** Point properties carried into the supercluster index (one per org). */
interface ClusterPointProps {
  npId: string;
  score: number;
  cat: string;
}

/** Aggregated cluster properties from map/reduce: dominant member + category composition. */
interface ClusterAggProps {
  topId: string;
  topScore: number;
  seedCat: string;
  mixed: boolean;
  /** Member count per category; drives the cluster ring so a group still says what its members DO. */
  catCounts: Record<string, number>;
}

export interface DiscoveryClusterPoint {
  kind: 'point';
  nonprofit: DiscoveryNonprofit;
}

export interface DiscoveryClusterGroup {
  kind: 'cluster';
  /** Stable synthetic id for marker diffing, e.g. `cluster:42`. */
  id: string;
  clusterId: number;
  /** Weighted centroid of the members — the true lat/lng the Mapbox host anchors to. */
  lng: number;
  lat: number;
  count: number;
  /** Representative member (highest priority) — drives the cluster face logo. */
  dominant: DiscoveryNonprofit;
  /** True when members span more than one category. */
  mixedCategory: boolean;
  /** Top categories by member share, largest first (at most CLUSTER_RING_MAX_SEGMENTS). */
  categoryShares: DiscoveryCategoryShare[];
}

export interface DiscoveryCategoryShare {
  category: string;
  /** Fraction of cluster members in this category, 0..1. */
  share: number;
}

/** Ring segments are capped so a 20-category metro cluster stays readable, not a pie chart. */
export const CLUSTER_RING_MAX_SEGMENTS = 4;

/**
 * Top categories of a cluster as fractions of its member count, largest first.
 * The remainder beyond the cap is deliberately dropped rather than lumped into
 * an "other" slice: the ring says "mostly education and youth work here", not
 * "here is an exhaustive census".
 */
export function topCategoryShares(
  catCounts: Record<string, number>,
  total: number,
  max: number = CLUSTER_RING_MAX_SEGMENTS,
): DiscoveryCategoryShare[] {
  if (!total || total <= 0) return [];
  return Object.entries(catCounts)
    .filter(([category, count]) => category !== '' && count > 0)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([category, count]) => ({ category, share: Math.min(1, count / total) }));
}

export type DiscoveryRenderUnit = DiscoveryClusterPoint | DiscoveryClusterGroup;

export interface DiscoveryClusterIndex {
  /** Render units (clusters + singletons) for the viewport bbox and zoom. */
  getRenderUnits(bbox: [number, number, number, number], zoom: number): DiscoveryRenderUnit[];
  /** Zoom at which a cluster first splits — pair with map.easeTo for a smooth split. */
  getExpansionZoom(clusterId: number): number;
  /** Member orgs of a cluster (for tap-spiderfy / previews). */
  getLeafNonprofits(clusterId: number, limit?: number): DiscoveryNonprofit[];
}

export interface BuildDiscoveryClusterIndexOptions {
  radius?: number;
  maxZoom?: number;
  minPoints?: number;
  /** Fixed timestamp for deterministic scoring in tests. */
  now?: number;
  /** Priority score (higher wins the cluster face). Defaults to MLII. */
  scoreOf?: (nonprofit: DiscoveryNonprofit) => number;
}

function isClusterFeature(
  feature:
    Supercluster.ClusterFeature<ClusterAggProps> | Supercluster.PointFeature<ClusterPointProps>,
): feature is Supercluster.ClusterFeature<ClusterAggProps> {
  const props = feature.properties as { cluster?: boolean } | null;
  return props != null && props.cluster === true;
}

/**
 * Hierarchical geographic clustering for Discovery Map markers (live behavior since
 * `DISCOVERY_CLUSTERING_ENABLED` flipped on, 2026-08-12). Wraps supercluster (the engine behind
 * Mapbox `cluster: true`): overlapping orgs aggregate at their weighted centroid and split into
 * smaller sub-clusters as you zoom in, instead of being spiral-nudged into a flower. Pure data —
 * no Mapbox, no DOM, no color — so it is deterministic and unit-testable. The clustering math
 * runs in Web Mercator space and is independent of the globe shader, so it is globe-safe;
 * positions are consumed via setLngLat at render time.
 */
export function buildDiscoveryClusterIndex(
  nonprofits: DiscoveryNonprofit[],
  options: BuildDiscoveryClusterIndexOptions = {},
): DiscoveryClusterIndex {
  const now = options.now ?? Date.now();
  const scoreOf = options.scoreOf ?? ((np: DiscoveryNonprofit) => calculateMLII(np, now));

  const byId = new Map<string, DiscoveryNonprofit>();
  const points: Supercluster.PointFeature<ClusterPointProps>[] = [];
  for (const np of nonprofits) {
    if (!np.id) continue;
    const coords = getNonprofitLatLng(np);
    if (!coords) continue;
    byId.set(np.id, np);
    points.push({
      type: 'Feature',
      properties: { npId: np.id, score: scoreOf(np), cat: np.category ?? '' },
      geometry: { type: 'Point', coordinates: [coords.lng, coords.lat] },
    });
  }

  const index = new Supercluster<ClusterPointProps, ClusterAggProps>({
    radius: options.radius ?? DISCOVERY_CLUSTER_RADIUS_PX,
    maxZoom: options.maxZoom ?? DISCOVERY_CLUSTER_MAX_ZOOM,
    minPoints: options.minPoints ?? DISCOVERY_CLUSTER_MIN_POINTS,
    map: (props): ClusterAggProps => ({
      topId: props.npId,
      topScore: props.score,
      seedCat: props.cat,
      mixed: false,
      catCounts: { [props.cat]: 1 },
    }),
    reduce: (acc, props): void => {
      if (props.topScore > acc.topScore) {
        acc.topScore = props.topScore;
        acc.topId = props.topId;
      }
      if (props.mixed || props.seedCat !== acc.seedCat) acc.mixed = true;
      // Reassigned, never mutated in place: supercluster shallow-clones the first
      // child's mapped props into the accumulator, so acc.catCounts can alias a
      // child's object and an in-place merge would corrupt sibling aggregates.
      const merged: Record<string, number> = { ...acc.catCounts };
      for (const [cat, n] of Object.entries(props.catCounts)) {
        merged[cat] = (merged[cat] ?? 0) + n;
      }
      acc.catCounts = merged;
    },
  });
  index.load(points);

  return {
    getRenderUnits(bbox, zoom) {
      const units: DiscoveryRenderUnit[] = [];
      for (const feature of index.getClusters(bbox, zoom)) {
        if (isClusterFeature(feature)) {
          const {
            cluster_id: clusterId,
            point_count: count,
            topId,
            mixed,
            catCounts,
          } = feature.properties;
          const dominant = byId.get(topId);
          if (!dominant) continue;
          const lng = feature.geometry.coordinates[0];
          const lat = feature.geometry.coordinates[1];
          if (typeof lng !== 'number' || typeof lat !== 'number') continue;
          units.push({
            kind: 'cluster',
            id: `cluster:${clusterId}`,
            clusterId,
            lng,
            lat,
            count,
            dominant,
            mixedCategory: mixed,
            categoryShares: topCategoryShares(catCounts ?? {}, count),
          });
        } else {
          const nonprofit = byId.get(feature.properties.npId);
          if (nonprofit) units.push({ kind: 'point', nonprofit });
        }
      }
      return units;
    },
    getExpansionZoom(clusterId) {
      return index.getClusterExpansionZoom(clusterId);
    },
    getLeafNonprofits(clusterId, limit = 50) {
      const out: DiscoveryNonprofit[] = [];
      for (const leaf of index.getLeaves(clusterId, limit)) {
        const np = byId.get(leaf.properties.npId);
        if (np) out.push(np);
      }
      return out;
    },
  };
}
