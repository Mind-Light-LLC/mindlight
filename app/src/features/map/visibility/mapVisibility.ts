/**
 * THE VISIBLE SET. One derivation, one answer, one place.
 *
 * Before this module the answer to "which organizations should this person see right
 * now" was emergent from about fifteen predicates spread across four files, and no
 * object in the codebase represented it. That is why the sidebar counter and the canvas
 * disagreed (the counter read after the first stage, the canvas after the last), and it
 * is why `operating_scale` had to lie: the tier gate knew an organization's reach but
 * not where the camera was, so a UK village preschool could only be made visible to
 * anyone by stamping it `national`, which then leaked it onto every other country's
 * view. A filter limitation had been pushed into the data.
 *
 * THE MODEL. The window is the query.
 *
 *   1. ELIGIBILITY  Does this person care about this org at all? Causes, type, size,
 *                   verification, layer, search text. Deliberately geography-free.
 *   2. WINDOW       Is it where they are looking? Viewport containment is the ONLY
 *                   geographic gate. Nothing else may hide an organization by place.
 *   3. RELEVANCE    How much does it matter at this altitude? A continuous score, not
 *                   a gate. `operating_scale` is a WEIGHT here and never a veto, so it
 *                   is free to be true.
 *   4. BUDGET       How many render units the view can carry. Overflow is COUNTED and
 *                   handed to clustering, never silently dropped.
 *
 * The property that makes the data honest again: relevance never reaches zero. An org
 * is outranked, never forbidden. So a window containing nothing but preschools shows
 * preschools, and the same preschool viewed from orbit simply loses to larger orgs on
 * merit rather than being categorically banned.
 */
import type { DiscoveryNonprofit } from '../types';
import { getNonprofitLatLng } from '../utils';
import { pixelsPerKmAtZoom } from '../utils/discoveryMapManifest';
import type { DiscoveryOperatingScale } from '../utils/discoveryGeographicScope';

export type GeoPoint = { lng: number; lat: number };

export type GeoBounds = {
  contains: (lngLat: [number, number]) => boolean;
};

/**
 * What the camera can see. `bounds` null means unbounded: the passive hero canvases
 * place everything they are given and never window it.
 */
export type MapWindow = {
  center: GeoPoint;
  zoom: number;
  bounds: GeoBounds | null;
  /** Viewport width in CSS px. Used to derive the camera's ground span. */
  widthPx: number;
};

/**
 * Approximate ground reach of an organization at each scale, in km. These are the radii
 * the tier system already used (LOCAL_RADIUS_KM 48, STATE_RADIUS_KM 400), extended to
 * the two larger bands, and they are only ever compared against the camera span as a
 * ratio, so their absolute precision matters much less than their spacing.
 */
export const REACH_KM: Record<DiscoveryOperatingScale, number> = {
  local: 48,
  regional: 400,
  national: 4000,
  global: 20000,
};

/** An org whose scale we do not know is presumed to serve its immediate area. */
export const UNKNOWN_SCALE_REACH_KM = REACH_KM.local;

/** How wide a span of ground the camera currently covers, in km. */
export function cameraSpanKm(window: MapWindow): number {
  const pxPerKm = pixelsPerKmAtZoom(window.zoom, window.center.lat);
  if (!Number.isFinite(pxPerKm) || pxPerKm <= 0) return Number.POSITIVE_INFINITY;
  return window.widthPx / pxPerKm;
}

/**
 * How well an organization's reach suits the current altitude, in (0, 1].
 *
 * Deliberately ASYMMETRIC. Zooming in past an org's reach never penalizes it: a global
 * charity headquartered on your street is still your neighbor and should still appear.
 * Zooming out past its reach decays it gently, so a preschool fades behind larger orgs
 * from orbit without ever being banned. The square root keeps that decay shallow enough
 * that a sparse window still fills with whatever is actually there.
 */
export function altitudeFit(
  scale: DiscoveryOperatingScale | null | undefined,
  spanKm: number,
): number {
  const reach = scale ? REACH_KM[scale] : UNKNOWN_SCALE_REACH_KM;
  if (!Number.isFinite(spanKm) || spanKm <= reach) return 1;
  return Math.sqrt(reach / spanKm);
}

/** Great-circle distance in km. */
export function distanceKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Closeness to the middle of the view, in [0, 1]. Ties are broken toward what the
 * person actually centered on, which is the one piece of intent the camera gives us.
 */
export function centralityScore(coords: GeoPoint, window: MapWindow): number {
  const span = cameraSpanKm(window);
  if (!Number.isFinite(span) || span <= 0) return 0.5;
  const km = distanceKm(window.center, coords);
  return 1 / (1 + (km / span) * 2);
}

export type RelevanceInput = {
  scale: DiscoveryOperatingScale | null | undefined;
  coords: GeoPoint;
  /** Platform signal (MLII or partner score), already normalized to roughly 0..1. */
  signal: number;
};

/**
 * The single ranking number. Altitude fit dominates, because it is what decides whether
 * a pin is meaningful at this height; centrality and platform signal order the rest.
 */
export function relevanceScore(input: RelevanceInput, window: MapWindow): number {
  const fit = altitudeFit(input.scale, cameraSpanKm(window));
  const centre = centralityScore(input.coords, window);
  const signal = Number.isFinite(input.signal) ? Math.max(0, Math.min(1, input.signal)) : 0;
  return fit * 0.6 + centre * 0.25 + signal * 0.15;
}

/**
 * Render-unit ceiling. With clustering live this is a PERFORMANCE bound, not an
 * aesthetic one: crowding is clustering's job now, so this no longer varies per tier
 * the way `MARKERS_PER_TIER` did. One number, eased down slightly at globe zooms where
 * the whole world competes for the same screen.
 */
export function renderBudget(window: MapWindow): number {
  if (window.zoom < 3) return 90;
  if (window.zoom < 6) return 120;
  return 150;
}

export type VisibilityInput = {
  /** Everything eligible: filters and search have ALREADY been applied. */
  eligible: DiscoveryNonprofit[];
  window: MapWindow;
  /** Never dropped and never windowed out (the open profile). */
  pinnedIds?: readonly string[];
  /** Resolves an org's operating scale. Injected so this module stays data-agnostic. */
  scaleOf: (np: DiscoveryNonprofit) => DiscoveryOperatingScale | null;
  /** Platform signal per org, roughly 0..1. */
  signalOf: (np: DiscoveryNonprofit) => number;
};

export type VisibleSet = {
  /** Matched the filters and the query, anywhere on earth. "68 organizations match". */
  eligibleCount: number;
  /** Eligible and inside the window, before the budget. "24 here". */
  inWindowCount: number;
  /** What renders, ranked. Clustering consumes this. */
  shown: DiscoveryNonprofit[];
  /** In-window but over budget. Counted so the UI can say so, never a silent loss. */
  overflowCount: number;
  budget: number;
};

function hasCoords(np: DiscoveryNonprofit): GeoPoint | null {
  const coords = getNonprofitLatLng(np);
  return coords ? { lng: coords.lng, lat: coords.lat } : null;
}

/**
 * Derive the visible set. Pure: no Mapbox, no clock, no module state, so the same
 * inputs always produce the same answer and every stage is testable on its own.
 */
export function resolveVisibleSet(input: VisibilityInput): VisibleSet {
  const { eligible, window, scaleOf, signalOf } = input;
  const pinned = new Set(input.pinnedIds ?? []);

  const eligibleCount = eligible.length;
  const scored: { np: DiscoveryNonprofit; score: number; pinned: boolean }[] = [];

  for (const np of eligible) {
    const coords = hasCoords(np);
    if (!coords) continue;
    const isPinned = Boolean(np.id && pinned.has(np.id));

    // WINDOW: the only geographic gate. A pinned org bypasses it so an open profile
    // never vanishes because the camera drifted.
    if (!isPinned && window.bounds && !window.bounds.contains([coords.lng, coords.lat])) {
      continue;
    }

    scored.push({
      np,
      pinned: isPinned,
      score: relevanceScore({ scale: scaleOf(np), coords, signal: signalOf(np) }, window),
    });
  }

  scored.sort((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return (a.np.id || '').localeCompare(b.np.id || '');
  });

  const budget = renderBudget(window);
  const shown = scored.slice(0, budget).map((entry) => entry.np);

  return {
    eligibleCount,
    inWindowCount: scored.length,
    shown,
    overflowCount: Math.max(0, scored.length - shown.length),
    budget,
  };
}
