import type mapboxgl from 'mapbox-gl';
import type { DiscoveryDensityTier, DiscoveryNonprofit } from '../types';
import { compareDiscoveryMarkerPriority, getNonprofitLatLng } from '../utils';
import {
  compareDiscoveryTierPriority,
  filterNonprofitsForDensityTier,
  filterNonprofitsInMapBounds,
  haversineDistanceKm,
  sortNonprofitsForDensityTier,
  type DiscoveryGeoContext,
  matchesTierScaleFilter,
} from './discoveryGeographicScope';
import {
  layoutMarkersWithCollision,
  quantizeCollisionAnchor,
  type ScreenPoint,
  type CollisionCandidate,
} from './discoveryMarkerCollision';
import {
  markerBudgetForView,
  MIN_VIEWPORT_MARKER_BUDGET,
  searchActiveMarkerBudget,
  VIEWPORT_MARKER_SELECTION_ZOOM,
  viewportConnectedMarkerBudget,
} from './discoveryMapManifest';
import { calculateMLII } from '@utils/ranking';

export type { DiscoveryDensityTier } from '../types';

export type DiscoveryMarkerDisplayCoord = {
  /** True geographic anchor — Mapbox host stays here. */
  lng: number;
  lat: number;
  /** Screen-space shift applied on inner `.marker` (not lng/lat). */
  offsetPx: { x: number; y: number };
  offset: boolean;
};

type LayoutOptions = { skipScopeFilter?: boolean; selectedId?: string | null };

/** Reuse prior collision offsets between layout passes (cleared when ids drop out). */
const stickyMarkerOffsets = new Map<string, ScreenPoint>();

/** Bucket zoom so tiny wheel jitter does not re-run collision spacing. */
export function layoutZoomBucket(mapZoom: number): number {
  return Math.round(mapZoom * 4) / 4;
}

export type SelectVisibleMarkersParams = {
  nonprofits: DiscoveryNonprofit[];
  densityTier: DiscoveryDensityTier;
  geo?: DiscoveryGeoContext;
  selectedId: string | null;
  map: mapboxgl.Map | null;
  mapReady: boolean;
  mapZoom?: number;
  /**
   * A search query is active, so `nonprofits` is already the matched set rather
   * than the browse universe. Lifts the operating-scale tier gate and the
   * per-tier numeric budget; see SEARCH_ACTIVE_MARKER_CEILING.
   */
  searchActive?: boolean;
};

function sortForMap(
  list: DiscoveryNonprofit[],
  densityTier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
): DiscoveryNonprofit[] {
  const now = Date.now();
  return [...list].sort((a, b) => {
    const mliiDelta = calculateMLII(b, now) - calculateMLII(a, now);
    if (mliiDelta !== 0) return mliiDelta;
    const tierDelta = compareDiscoveryTierPriority(a, b, densityTier, geo);
    if (tierDelta !== 0) return tierDelta;
    const markerDelta = compareDiscoveryMarkerPriority(a, b);
    if (markerDelta !== 0) return markerDelta;
    return (a.id || '').localeCompare(b.id || '');
  });
}

function geoAtMapCenter(map: mapboxgl.Map): DiscoveryGeoContext {
  const center = map.getCenter();
  return { coords: [center.lng, center.lat] };
}

function usesViewportSelection(
  densityTier: DiscoveryDensityTier,
  zoom: number | undefined,
): boolean {
  if (densityTier !== 'global') return true;
  return (zoom ?? 0) >= VIEWPORT_MARKER_SELECTION_ZOOM;
}

/** Pad with nearest orgs until the viewport meets the density floor (≈40+). */
const previousNearestIds = new Set<string>();

/** Pad with nearest orgs until the viewport meets the density floor (≈40+). */
function fillViewportToBudget(
  inViewport: DiscoveryNonprofit[],
  pool: DiscoveryNonprofit[],
  map: mapboxgl.Map,
  budget: number,
  selectedId: string | null,
  densityTier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
): DiscoveryNonprofit[] {
  const sortedInView = sortForMap(inViewport, densityTier, geo);
  const needed = Math.max(0, budget - sortedInView.length);
  if (needed <= 0) {
    previousNearestIds.clear();
    return sortedInView.slice(0, budget);
  }

  const center = map.getCenter();
  const viewer = { lat: center.lat, lng: center.lng };
  const seen = new Set(sortedInView.map((np) => np.id).filter(Boolean));

  const paddingCandidates = pool.filter((np) => np.id && !seen.has(np.id) && np.id !== selectedId);

  const mapped = paddingCandidates.map((np) => {
    const coords = getNonprofitLatLng(np);
    if (!coords) {
      return { np, km: Number.POSITIVE_INFINITY, effectiveKm: Number.POSITIVE_INFINITY };
    }
    const km = haversineDistanceKm(viewer, coords);
    // If this pin was in our previous nearest padding list, apply a 30% stickiness discount to prevent flicker
    const isSticky = np.id && previousNearestIds.has(np.id);
    const effectiveKm = isSticky ? km * 0.7 : km;
    return { np, km, effectiveKm };
  });

  mapped.sort((a, b) => a.effectiveKm - b.effectiveKm);

  const chosenEntries = mapped.slice(0, needed);
  const nearest = chosenEntries.map((entry) => entry.np);

  previousNearestIds.clear();
  for (const entry of chosenEntries) {
    if (entry.np.id) {
      previousNearestIds.add(entry.np.id);
    }
  }

  return sortForMap([...sortedInView, ...nearest], densityTier, geo).slice(0, budget);
}

/** Preserve manifest order — used by passive homepage hero (no MLII resort or tier cap). */
export function selectHeroFixedMarkers(nonprofits: DiscoveryNonprofit[]): DiscoveryNonprofit[] {
  return nonprofits.filter((np) => np.id && getNonprofitLatLng(np));
}

/** Viewport bounds first, then nearest fill to MIN budget → MLII sort. */
export function selectVisibleMarkers({
  nonprofits,
  densityTier,
  geo,
  selectedId,
  map,
  mapReady,
  mapZoom,
  searchActive = false,
}: SelectVisibleMarkersParams): DiscoveryNonprofit[] {
  // Enforce strict operating scale gating first to filter out nonprofits of other zoom scales.
  // An active search skips it: every row here already matched an explicit query, and the
  // scale gate is categorical, so at the local tier it dropped a matching national org
  // outright rather than ranking it lower. That is the 5-match-1-pin defect.
  const scaleGatedNonprofits = nonprofits.filter((np) => {
    if (selectedId && np.id === selectedId) return true;
    if (searchActive) return true;
    return matchesTierScaleFilter(np, densityTier);
  });

  const zoom = mapZoom ?? (mapReady && map ? map.getZoom() : undefined);
  const viewportMode = usesViewportSelection(densityTier, zoom);
  const selectionGeo = map && mapReady && viewportMode ? geoAtMapCenter(map) : geo;

  if (viewportMode && map && mapReady) {
    const bounds = map.getBounds();
    const inViewport = filterNonprofitsInMapBounds(scaleGatedNonprofits, bounds, selectedId);
    const budget = searchActive
      ? searchActiveMarkerBudget(scaleGatedNonprofits.length)
      : Math.max(
          MIN_VIEWPORT_MARKER_BUDGET,
          viewportConnectedMarkerBudget(densityTier, zoom ?? map.getZoom(), inViewport.length),
        );
    return fillViewportToBudget(
      inViewport,
      scaleGatedNonprofits,
      map,
      budget,
      selectedId,
      densityTier,
      selectionGeo,
    );
  }

  const budget = searchActive
    ? searchActiveMarkerBudget(scaleGatedNonprofits.length)
    : zoom !== undefined
      ? markerBudgetForView(densityTier, zoom)
      : Math.max(
          MIN_VIEWPORT_MARKER_BUDGET,
          markerBudgetForView(densityTier, densityTier === 'local' ? 9 : 3),
        );
  // filterNonprofitsForDensityTier applies the scale gate AND the tier radius (48km at
  // local), so it has to be skipped too: a match 60km away is still a match.
  const tierScoped = searchActive
    ? scaleGatedNonprofits
    : filterNonprofitsForDensityTier(scaleGatedNonprofits, densityTier, selectionGeo);
  return sortForMap(tierScoped, densityTier, geo).slice(0, budget);
}

function sortedForLayout(
  nonprofits: DiscoveryNonprofit[],
  tier: DiscoveryDensityTier,
  geo: DiscoveryGeoContext | undefined,
  options?: LayoutOptions,
): DiscoveryNonprofit[] {
  if (options?.skipScopeFilter) return nonprofits;
  return sortNonprofitsForDensityTier(nonprofits, tier, geo);
}

/** Collision layout with true anchors + screen offset (all tiers including global). */
export function layoutMarkerDisplayCoords(
  map: mapboxgl.Map,
  nonprofits: DiscoveryNonprofit[],
  tier: DiscoveryDensityTier,
  geo?: DiscoveryGeoContext,
  options?: LayoutOptions,
): Map<string, DiscoveryMarkerDisplayCoord> {
  const sorted = sortedForLayout(nonprofits, tier, geo, options);

  const candidates: CollisionCandidate[] = [];
  const idToNonprofit = new Map<string, DiscoveryNonprofit>();

  for (const np of sorted) {
    if (!np.id) continue;
    const coords = getNonprofitLatLng(np);
    if (!coords) continue;

    // Project geographic anchor to screen space point
    const point = map.project(coords);
    candidates.push({
      id: np.id,
      anchor: quantizeCollisionAnchor({ x: point.x, y: point.y }),
    });
    idToNonprofit.set(np.id, np);
  }

  const mapZoom = layoutZoomBucket(map.getZoom());
  const preserveAtAnchor = options?.selectedId ? [options.selectedId] : [];

  const { placed, deferredIds } = layoutMarkersWithCollision(candidates, mapZoom, tier, {
    preserveAtAnchor,
    stickyOffsets: stickyMarkerOffsets,
    latitudeDeg: map.getCenter().lat,
  });

  /*
   * Deferred units re-anchor here rather than being omitted. That omission was correct
   * while a deferral meant "this pin could only be shown by drifting it somewhere
   * dishonest". Under DISCOVERY_ANCHOR_STRICT the budget is 0, so a deferral only ever
   * means "this pin overlaps another one" — and dropping an organization off the map to
   * avoid an overlap is the worse of the two failures. This matches what the clustered
   * path already does (see layoutClusteredDisplayCoords).
   */
  const renderable = [...placed, ...deferredIds.map((id) => ({ id, offset: false, screen: null }))];

  const nextStickyOffsets = new Map<string, ScreenPoint>();
  const result = new Map<string, DiscoveryMarkerDisplayCoord>();

  for (const p of renderable) {
    const np = idToNonprofit.get(p.id);
    if (!np) continue;
    const coords = getNonprofitLatLng(np);
    if (!coords) continue;

    const candidate = p.screen ? candidates.find((c) => c.id === p.id) : null;
    const dx = candidate && p.screen ? p.screen.x - candidate.anchor.x : 0;
    const dy = candidate && p.screen ? p.screen.y - candidate.anchor.y : 0;

    if (p.offset) {
      nextStickyOffsets.set(p.id, { x: dx, y: dy });
    }

    result.set(p.id, {
      lng: coords.lng,
      lat: coords.lat,
      offsetPx: { x: dx, y: dy },
      offset: p.offset,
    });
  }

  stickyMarkerOffsets.clear();
  for (const [key, val] of nextStickyOffsets) {
    stickyMarkerOffsets.set(key, val);
  }

  return result;
}

/** Pre-map fallback: true coords, zero offset (no collision without projection). */
export function layoutMarkerDisplayCoordsGeographic(
  nonprofits: DiscoveryNonprofit[],
  tier: DiscoveryDensityTier,
  geo?: DiscoveryGeoContext,
  options?: LayoutOptions,
): Map<string, DiscoveryMarkerDisplayCoord> {
  const sorted = sortedForLayout(nonprofits, tier, geo, options);
  const result = new Map<string, DiscoveryMarkerDisplayCoord>();
  for (const np of sorted) {
    if (!np.id) continue;
    const coords = getNonprofitLatLng(np);
    if (!coords) continue;
    result.set(np.id, {
      lng: coords.lng,
      lat: coords.lat,
      offsetPx: { x: 0, y: 0 },
      offset: false,
    });
  }
  return result;
}
