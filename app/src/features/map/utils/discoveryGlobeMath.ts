/**
 * 3D GLOBE MATHEMATICAL HORIZON OCCLUSION
 *
 * Provides trigonometric unit-vector projections to detect if a geographic
 * coordinate is on the visible front-facing hemisphere of a 3D globe relative
 * to the camera center, or hidden behind the horizon.
 */

export interface DiscoveryLatLng {
  lat: number;
  lng: number;
}

/**
 * Checks if a coordinate is visible on the front-facing hemisphere of a 3D globe.
 *
 * Uses the dot product of 3D unit vectors.
 * - Center coordinate (camera) = u_c
 * - Target coordinate (marker) = u_m
 *
 * If the dot product (cos(theta)) is less than 0.15, the angular separation is
 * greater than ~81.4 degrees, meaning it has rotated behind the visible horizon
 * under Mapbox GL globe perspective projection.
 */
export function isCoordinateVisibleOnGlobe(
  center: DiscoveryLatLng,
  coord: DiscoveryLatLng,
): boolean {
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const lat1 = toRad(center.lat);
  const lng1 = toRad(center.lng);
  const lat2 = toRad(coord.lat);
  const lng2 = toRad(coord.lng);

  // Dot product of the two 3D unit vectors on a sphere
  const cosDiffLng = Math.cos(lng1 - lng2);
  const dotProduct = Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * cosDiffLng;

  // 0.15 threshold matches the visible edge of Mapbox GL's globe horizon
  return dotProduct >= 0.15;
}

const GLOBE_HARD_HORIZON = 0.15;
const GLOBE_SOFT_HORIZON = 0.25;

function globeDotProduct(center: DiscoveryLatLng, coord: DiscoveryLatLng): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const lat1 = toRad(center.lat);
  const lng1 = toRad(center.lng);
  const lat2 = toRad(coord.lat);
  const lng2 = toRad(coord.lng);
  const cosDiffLng = Math.cos(lng1 - lng2);
  return Math.sin(lat1) * Math.sin(lat2) + Math.cos(lat1) * Math.cos(lat2) * cosDiffLng;
}

/** 0 = behind horizon, 1 = fully visible; soft band between hard and soft thresholds. */
export function globeHorizonVisibilityFactor(
  center: DiscoveryLatLng,
  coord: DiscoveryLatLng,
): number {
  const dot = globeDotProduct(center, coord);
  if (dot >= GLOBE_SOFT_HORIZON) return 1;
  if (dot < GLOBE_HARD_HORIZON) return 0;
  return (dot - GLOBE_HARD_HORIZON) / (GLOBE_SOFT_HORIZON - GLOBE_HARD_HORIZON);
}
