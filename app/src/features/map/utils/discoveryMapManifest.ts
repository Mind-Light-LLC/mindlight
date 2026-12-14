import type { DiscoveryDensityTier } from '../types';

/** Minimum pins to show in the current map view when data allows. */
export const MIN_VIEWPORT_MARKER_BUDGET = 40;

/** At this zoom and above, markers are chosen from the visible viewport (all tiers). */
export const VIEWPORT_MARKER_SELECTION_ZOOM = 4;

/** Max pins per dial tier (viewport). */
export const MARKERS_PER_TIER: Record<DiscoveryDensityTier, number> = {
  global: 100,
  national: 90,
  regional: 70,
  local: 55,
};

/** Camera zoom when flying via the dial (shell). */
export const ZOOM_FOR_TIER: Record<DiscoveryDensityTier, number> = {
  global: 1.55,
  national: 3.6,
  regional: 5.4,
  local: 10.75,
};

/** Hysteresis bands: map zoom → suggested dial tier. */
export const TIER_FROM_ZOOM_BANDS: {
  tier: DiscoveryDensityTier;
  minZoom: number;
  maxZoom: number;
}[] = [
  { tier: 'global', minZoom: -Infinity, maxZoom: 2.5 },
  { tier: 'national', minZoom: 2.5, maxZoom: 4.5 },
  { tier: 'regional', minZoom: 4.5, maxZoom: 8.25 },
  { tier: 'local', minZoom: 8.25, maxZoom: Infinity },
];

/** ~30 mi — hyperlocal discovery around the viewer. */
export const LOCAL_RADIUS_KM = 48;
export const STATE_RADIUS_KM = 400;

/* Hover-card dwell constants live with the card itself:
   MARKER_HOVER_CARD_ENTER_DELAY_MS / MARKER_HOVER_CARD_GRACE_MS in markerHoverCard.ts. */
export const GLOBAL_TIER_STABLE_ZOOM_MAX = 3;

export const MIN_MARKER_GAP_PX = 15;
/** Matches `.marker` in DiscoveryMap.module.css: 2.1rem + 3px border×2 + 3px ring×2 ≈ 48px outer. */
export const MARKER_OUTER_DIAMETER_PX = 48;
export const MIN_MARKER_CENTER_DISTANCE_PX = MARKER_OUTER_DIAMETER_PX + MIN_MARKER_GAP_PX;
/**
 * Geographic clustering (supercluster) is the live density behavior on interactive
 * canvases: overlapping orgs aggregate into a cluster coin (dominant member's face plus a
 * "+N" badge) anchored at the members' true centroid, and split apart as you zoom in.
 * Enabled 2026-08-12 on founder escalation: screen-space collision nudges at mid zooms
 * implied tens of km of ground distance, which is how coastal pins rendered over the
 * ocean. Veto path: flip to false to fall back to spiral-nudge collision only (nudges
 * stay capped by MAX_NUDGE_GROUND_KM either way, so overflow defers instead of drifting).
 */
export const DISCOVERY_CLUSTERING_ENABLED = true;
/** supercluster grouping radius in px (~marker footprint plus breathing room). */
// 60 -> 44 -> 32, founder direction 2026-08-18 in two steps ("i dont like it
// groups", then "break the metros into smaller clusters earlier"): at 44 the
// whole bay still collapsed to a +80 coin at regional zoom. 32 trades a little
// coin overlap (allowed under anchor-strict; collision polish handles it) for
// metros splitting into neighborhood-sized groups a zoom level sooner.
export const DISCOVERY_CLUSTER_RADIUS_PX = 32;
/**
 * Beyond this zoom, points render individually (Phase 2 tap-spiderfy handles true
 * co-location). Raised 14 -> 16 with DISCOVERY_ANCHOR_STRICT: clustering is now the ONLY
 * overlap mechanism, so it has to reach the zooms the spiral nudge used to cover. At z16
 * the 60px grouping radius is ~60m of ground, so what still overlaps above it is two
 * organizations at genuinely the same address, which is a fact worth showing.
 */
// 16 -> 10 -> 9. supercluster's maxZoom is the LAST zoom level that still
// returns clusters; the first unclustered (leaf) tree lives at maxZoom + 1.
// The cluster layout floors the camera zoom before querying the index
// (Math.floor(10.75) === 10), so this must be 9: the LOCAL camera preset
// (10.75) then resolves trees[10] — the unclustered leaf tree — and every org
// renders as its own category-colored pin. At 10 the floored LOCAL zoom hit a
// still-clustered tree and dense metros stayed as "+N" coins (the
// adf69c10d defect). Clustering is a mid-altitude reading aid, not a
// street-level one.
export const DISCOVERY_CLUSTER_MAX_ZOOM = 9;
/** Minimum points before a cluster forms; singletons stay as logo pins. */
// 2 -> 3, same direction: a pair renders as two real pins (collision polish
// handles them); only three or more merge into a cluster coin.
export const DISCOVERY_CLUSTER_MIN_POINTS = 3;

/** Zoom-adaptive ceiling before tier cap and collision. */
export function zoomPinBudget(mapZoom: number): number {
  if (mapZoom <= 3) return 80;
  if (mapZoom <= 5) return 55;
  if (mapZoom <= 7) return MIN_VIEWPORT_MARKER_BUDGET;
  return MIN_VIEWPORT_MARKER_BUDGET + 5;
}

/** Earth's equatorial circumference (km) — the Web Mercator scale basis. */
export const EARTH_CIRCUMFERENCE_KM = 40075.016686;
/** Mapbox GL world width in CSS px at zoom 0 (512px tiles; supercluster's extent too). */
const MERCATOR_WORLD_PX_AT_ZOOM_0 = 512;
/**
 * Anchor honesty budget: a collision nudge may never imply a ground position farther
 * than this from the org's true coordinates, at any zoom. 2.5km keeps a nudged pin
 * inside its own neighborhood at street zoom and makes coastline-scale drift (the
 * "nonprofits in the ocean" defect) geometrically impossible. Density beyond the
 * budget is clustering's job, not the spiral's.
 */
export const MAX_NUDGE_GROUND_KM = 2.5;

/**
 * ANCHOR STRICT: a marker renders at its true coordinates, at every zoom, always.
 *
 * The ground cap above made drift SMALL. It could not make it ZERO, because a nudge
 * expressed in screen pixels is not a place. Hold one 120px offset and zoom in from
 * 10.5 to 16 at Los Angeles latitude and its implied ground position walks from 5,377m
 * off true to 119m off true: the pin slides across the basemap for the whole gesture.
 * Zoom back out under ~10.3 and the budget returns to 0, so the offset is dropped and
 * the pin snaps home. The 320ms CSS transition on `.markerOffsetWrap` then animates
 * every one of those corrections, which is what made pins read as flying alongside the
 * camera rather than sitting on the map. Reported by Dishant 2026-08-12, after the
 * ground cap had already fixed the ocean case.
 *
 * The two properties are irreconcilable: you cannot both nudge in screen space and hold
 * a fixed geographic position. This picks position. Overlap is resolved ONLY by
 * geographic clustering, which aggregates at a real centroid and is therefore honest at
 * every zoom; residual co-location renders as overlap, which is the truthful picture.
 *
 * Veto path (same shape as DISCOVERY_CLUSTERING_ENABLED): flip to false to restore the
 * ground-capped spiral nudge. `groundCappedNudgePx` keeps that math intact and tested,
 * so the anti-ocean guarantee survives the veto.
 */
export const DISCOVERY_ANCHOR_STRICT = true;

/** Screen px per km of ground distance in Web Mercator at a given zoom + latitude. */
export function pixelsPerKmAtZoom(mapZoom: number, latitudeDeg = 0): number {
  // Clamp to Web Mercator's usable band; cos → 0 at the poles would explode the scale.
  const lat = Math.min(85, Math.abs(latitudeDeg));
  const worldPx = MERCATOR_WORLD_PX_AT_ZOOM_0 * Math.pow(2, mapZoom);
  return worldPx / (EARTH_CIRCUMFERENCE_KM * Math.cos((lat * Math.PI) / 180));
}

/** Screen-space spread shape by tier — the ceiling ABOVE the ground-distance gate. */
function screenNudgeCeilingPx(mapZoom: number, tier?: DiscoveryDensityTier): number {
  if (tier === 'local' || mapZoom >= 8.25) return 120;
  if (tier === 'regional') return Math.min(96, Math.max(56, (9 - mapZoom) * 12 + 40));
  const inverse = Math.min(72, Math.max(32, (9 - mapZoom) * 10));
  if (tier === 'global') return Math.min(112, inverse + 24);
  return Math.min(80, Math.max(40, inverse));
}

/**
 * Max screen-space nudge when resolving collisions, gated by anchor truth: the budget
 * is the pixel equivalent of MAX_NUDGE_GROUND_KM at this zoom/latitude, so a nudged
 * pin's implied ground position always stays within walking distance of its real
 * coordinates. Below the zoom where even one marker-width (48px) of nudge would
 * overshoot that distance, the budget is 0 and overlap resolution belongs entirely to
 * geographic clustering. This subsumes the old `zoom < 4` guard and extends it to
 * every zoom where screen offsets were geographically dishonest (~zoom 10 and below).
 */
export function groundCappedNudgePx(
  mapZoom: number,
  tier?: DiscoveryDensityTier,
  latitudeDeg = 0,
): number {
  const groundCapPx = MAX_NUDGE_GROUND_KM * pixelsPerKmAtZoom(mapZoom, latitudeDeg);
  if (groundCapPx < MARKER_OUTER_DIAMETER_PX) return 0;
  return Math.min(groundCapPx, screenNudgeCeilingPx(mapZoom, tier));
}

/**
 * The live nudge budget. Zero under DISCOVERY_ANCHOR_STRICT, which is the shipped
 * behavior: with no offset there is nothing that can change with zoom, so a pin's
 * screen position is a pure function of its coordinates and the camera. See the flag.
 */
export function maxNudgePxForZoom(
  mapZoom: number,
  tier?: DiscoveryDensityTier,
  latitudeDeg = 0,
): number {
  if (DISCOVERY_ANCHOR_STRICT) return 0;
  return groundCappedNudgePx(mapZoom, tier, latitudeDeg);
}

export function markerBudgetForView(tier: DiscoveryDensityTier, mapZoom: number): number {
  return Math.max(
    MIN_VIEWPORT_MARKER_BUDGET,
    Math.min(MARKERS_PER_TIER[tier], zoomPinBudget(mapZoom)),
  );
}

/**
 * Absolute render-safety ceiling while a search query is active.
 *
 * The tier caps above exist to keep an UNDIRECTED browse legible: nobody asked
 * for those pins, so the dial decides how many the globe can carry. A typed
 * query is the opposite situation. It is explicit intent, and a search that
 * answers "food bank" with one pin while four more matched is not a density
 * decision, it is a wrong answer. So an active query lifts both caps: the
 * operating-scale tier gate (a national food bank was dropped outright at the
 * local tier, which is where the 5-match-1-pin report came from) and the
 * numeric per-tier budget.
 *
 * What does NOT lift is render safety. This ceiling is the one remaining bound,
 * and it can be this generous only because clustering is live
 * (DISCOVERY_CLUSTERING_ENABLED, T146): over-budget matches aggregate into
 * cluster coins at their true centroid rather than mounting 300 DOM markers, so
 * "accounted for" means placed or clustered, never silently dropped.
 */
export const SEARCH_ACTIVE_MARKER_CEILING = 300;

/** Marker budget while a search query is active: every match, up to the safety ceiling. */
export function searchActiveMarkerBudget(matchCount: number): number {
  return Math.max(
    MIN_VIEWPORT_MARKER_BUDGET,
    Math.min(Math.max(0, matchCount), SEARCH_ACTIVE_MARKER_CEILING),
  );
}

/** When the map knows its bounds, show every in-view org up to a perf cap. */
export function viewportConnectedMarkerBudget(
  tier: DiscoveryDensityTier,
  mapZoom: number,
  inViewportCount: number,
): number {
  const tierCap = MARKERS_PER_TIER[tier];
  const zoomCap = zoomPinBudget(mapZoom);
  const perfCap = Math.max(tierCap, zoomCap, MIN_VIEWPORT_MARKER_BUDGET, 150);
  if (inViewportCount <= 0) return markerBudgetForView(tier, mapZoom);
  return Math.min(Math.max(inViewportCount, MIN_VIEWPORT_MARKER_BUDGET), perfCap);
}

export function densityTierFromMapZoom(zoom: number): DiscoveryDensityTier {
  for (const band of TIER_FROM_ZOOM_BANDS) {
    if (zoom >= band.minZoom && zoom < band.maxZoom) {
      return band.tier;
    }
  }
  return 'local';
}
