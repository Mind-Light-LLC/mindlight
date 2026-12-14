import type { DiscoveryNonprofit } from '../types';
import { getNonprofitLatLng } from '../utils';
import { ZOOM_FOR_TIER } from './discoveryMapManifest';

/** `[[west, south], [east, north]]`, the tuple form Mapbox's `cameraForBounds` accepts. */
export type LngLatBoundsTuple = [[number, number], [number, number]];

/**
 * Where a tap on a cluster coin should take the camera. Pure data, computed at
 * layout time from the cluster's members, so the tap handler needs no index.
 */
export interface ClusterFlightTarget {
  /** Encloses every member. Null when they all share one point (same address). */
  bounds: LngLatBoundsTuple | null;
  /** The cluster's true centroid: the fallback center when there is nothing to frame. */
  center: [number, number];
  /**
   * Never land short of the zoom at which the cluster splits, or the coin the
   * visitor just tapped would still be sitting there after the flight.
   */
  minZoom: number;
  /**
   * Never fly past the local preset. Beyond it clustering is off and every org
   * is its own pin, so there is nothing closer worth landing on.
   */
  maxZoom: number;
}

/** Screen padding around the framed members, so the outermost pins are not on the edge. */
export const CLUSTER_FLIGHT_PADDING_PX = 96;

/**
 * Flight length. Longer than the old 700ms ease because this is a flight, not a
 * step: the camera arcs out and back in over the members' area.
 */
export const CLUSTER_FLIGHT_DURATION_MS = 1300;

/**
 * Frame every member of a cluster.
 *
 * Founder direction 2026-09-14: tapping a +N coin used to ease the camera one
 * expansion step (`getClusterExpansionZoom`), which for a tight metro cluster
 * meant landing on another +N coin and tapping again, and again. A tap on a
 * group should fly INTO the area the group occupies, landing with every member
 * on screen. The bounds are the members' true coordinates, so the flight is
 * honest about where they are, and the split still happens because the landing
 * zoom is floored at the expansion zoom.
 */
export function clusterFlightTarget(
  members: readonly DiscoveryNonprofit[],
  centroid: [number, number],
  expansionZoom: number,
): ClusterFlightTarget {
  let west = Number.POSITIVE_INFINITY;
  let south = Number.POSITIVE_INFINITY;
  let east = Number.NEGATIVE_INFINITY;
  let north = Number.NEGATIVE_INFINITY;
  let placed = 0;
  for (const member of members) {
    const coords = getNonprofitLatLng(member);
    if (!coords) continue;
    placed += 1;
    west = Math.min(west, coords.lng);
    east = Math.max(east, coords.lng);
    south = Math.min(south, coords.lat);
    north = Math.max(north, coords.lat);
  }
  const maxZoom = ZOOM_FOR_TIER.local;
  const minZoom = Math.min(maxZoom, Math.max(0, expansionZoom));
  // One point, or none we could place: there is no area to frame. Land on the
  // centroid at the local preset, where co-located orgs render as their own pins.
  const spans = placed > 1 && (east > west || north > south);
  return {
    bounds: spans
      ? [
          [west, south],
          [east, north],
        ]
      : null,
    center: centroid,
    minZoom,
    maxZoom,
  };
}

/** The slice of a Mapbox map the flight needs; narrow so tests can stub it. */
export interface ClusterFlightMapLike {
  cameraForBounds(
    bounds: LngLatBoundsTuple,
    options: { padding: number; maxZoom: number },
  ): { center?: unknown; zoom?: number } | null | undefined;
}

export interface ClusterFlightCamera {
  center: [number, number];
  zoom: number;
}

function toLngLatTuple(value: unknown, fallback: [number, number]): [number, number] {
  if (Array.isArray(value) && typeof value[0] === 'number' && typeof value[1] === 'number') {
    return [value[0], value[1]];
  }
  if (value && typeof value === 'object') {
    const { lng, lat } = value as { lng?: unknown; lat?: unknown };
    if (typeof lng === 'number' && typeof lat === 'number') return [lng, lat];
  }
  return fallback;
}

/**
 * Resolve the landing camera for a flight target against the live map. The
 * viewport size is what decides the zoom that fits the bounds, which is why
 * this cannot be computed at layout time; the target carries everything else.
 */
export function resolveClusterFlightCamera(
  map: ClusterFlightMapLike,
  target: ClusterFlightTarget,
): ClusterFlightCamera {
  const fallback: ClusterFlightCamera = { center: target.center, zoom: target.maxZoom };
  if (!target.bounds) return fallback;
  const camera = map.cameraForBounds(target.bounds, {
    padding: CLUSTER_FLIGHT_PADDING_PX,
    maxZoom: target.maxZoom,
  });
  if (!camera || typeof camera.zoom !== 'number' || !Number.isFinite(camera.zoom)) {
    return fallback;
  }
  const zoom = Math.min(target.maxZoom, Math.max(target.minZoom, camera.zoom));
  return { center: toLngLatTuple(camera.center, target.center), zoom };
}
