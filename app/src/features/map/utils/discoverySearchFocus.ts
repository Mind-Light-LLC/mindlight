/**
 * Camera target for a set of search matches.
 *
 * Why this exists: keyword search filtered the feed but never moved the camera, and
 * the canvas only mounts pins inside the current viewport. So a query that matched
 * two orgs in Ohio while the globe sat on the Atlantic printed "2 matches" over an
 * empty planet. The count was the only evidence the search had done anything.
 *
 * Pure and Mapbox-free so it can be unit tested; the caller feeds the result into
 * the model's `flyToCoords`.
 */
import { getNonprofitLatLng } from '../utils';
import type { DiscoveryNonprofit } from '../types';
import { ZOOM_FOR_TIER } from './discoveryMapManifest';

export interface DiscoverySearchFocus {
  center: [number, number];
  zoom: number;
}

/** Leaves room around the outermost pins instead of pinning them to the viewport edge. */
const FIT_PADDING_FACTOR = 2.2;
/** A single match should not slam to street level; one tier out reads better. */
const SINGLE_MATCH_ZOOM = ZOOM_FOR_TIER.regional;

function fitZoomForSpan(spanDegrees: number): number {
  if (!Number.isFinite(spanDegrees) || spanDegrees <= 0) return SINGLE_MATCH_ZOOM;
  const padded = Math.min(360, spanDegrees * FIT_PADDING_FACTOR);
  const zoom = Math.log2(360 / padded);
  return Math.min(ZOOM_FOR_TIER.local, Math.max(ZOOM_FOR_TIER.global, zoom));
}

/**
 * Returns the center + zoom that frames every match, or `null` when nothing in the
 * set carries usable coordinates. Callers treat `null` as "do not move the camera".
 */
export function getDiscoverySearchFocus(
  matches: readonly DiscoveryNonprofit[],
): DiscoverySearchFocus | null {
  const points = matches
    .map((match) => getNonprofitLatLng(match))
    .filter((point): point is { lat: number; lng: number } => point !== null);

  if (points.length === 0) return null;
  if (points.length === 1) {
    return { center: [points[0].lng, points[0].lat], zoom: SINGLE_MATCH_ZOOM };
  }

  const lats = points.map((point) => point.lat);
  const lngs = points.map((point) => point.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);

  const center: [number, number] = [(minLng + maxLng) / 2, (minLat + maxLat) / 2];
  // Latitude degrees are wider on screen than longitude degrees at the poles, but
  // for a fit-to-results camera the larger of the two spans is the binding one.
  const span = Math.max(maxLat - minLat, maxLng - minLng);

  return { center, zoom: fitZoomForSpan(span) };
}
