import type { DiscoveryDensityTier } from '../types';
import { MIN_MARKER_CENTER_DISTANCE_PX, maxNudgePxForZoom } from './discoveryMapManifest';

export type ScreenPoint = { x: number; y: number };

export type CollisionCandidate = {
  id: string;
  anchor: ScreenPoint;
};

export type PlacedMarker = {
  id: string;
  screen: ScreenPoint;
  offset: boolean;
};

/** Finer radii so dense city clusters can spread without huge jumps. */
const SPIRAL_STEPS = [
  0, 4, 8, 12, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 56, 64, 72, 80, 88, 96, 104, 112, 120,
];

function distance(a: ScreenPoint, b: ScreenPoint): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

function collides(candidate: ScreenPoint, placed: ScreenPoint[]): boolean {
  return placed.some((p) => distance(candidate, p) < MIN_MARKER_CENTER_DISTANCE_PX);
}

function spiralOffsets(maxNudgePx: number): ScreenPoint[] {
  const offsets: ScreenPoint[] = [{ x: 0, y: 0 }];
  for (const radius of SPIRAL_STEPS) {
    if (radius > maxNudgePx) break;
    if (radius === 0) continue;
    const angles = radius <= 32 ? 12 : 8;
    for (let i = 0; i < angles; i++) {
      const theta = (i / angles) * Math.PI * 2;
      offsets.push({
        x: Math.cos(theta) * radius,
        y: Math.sin(theta) * radius,
      });
    }
  }
  return offsets;
}

/** Quantize projected anchors so sub-pixel map jitter does not reshuffle layout. */
export const COLLISION_ANCHOR_QUANTIZE_PX = 4;

export function quantizeCollisionAnchor(point: ScreenPoint): ScreenPoint {
  const q = COLLISION_ANCHOR_QUANTIZE_PX;
  return {
    x: Math.round(point.x / q) * q,
    y: Math.round(point.y / q) * q,
  };
}

export type CollisionLayoutOptions = {
  /** Always placed at true anchor first (e.g. selected pin). */
  preserveAtAnchor?: string[];
  /** Reuse prior screen offsets when still collision-free (reduces shuffle on refresh). */
  stickyOffsets?: Map<string, ScreenPoint>;
  /** Map-center latitude — scales the ground-distance nudge cap (defaults to equator, the strictest). */
  latitudeDeg?: number;
};

function placePreserveAtAnchor(
  candidates: CollisionCandidate[],
  preserveIds: string[],
  placedScreens: ScreenPoint[],
  placed: PlacedMarker[],
): CollisionCandidate[] {
  const preserveSet = new Set(preserveIds);
  const remaining: CollisionCandidate[] = [];

  for (const candidate of candidates) {
    if (!preserveSet.has(candidate.id)) {
      remaining.push(candidate);
      continue;
    }
    placedScreens.push(candidate.anchor);
    placed.push({
      id: candidate.id,
      screen: candidate.anchor,
      offset: false,
    });
  }

  return remaining;
}

/**
 * Place markers in priority order with ≥15px gap between edges. The nudge budget is
 * capped by ground distance (see `maxNudgePxForZoom`), so placement never implies a
 * position far from the true anchor. Returns ids that could not be placed within the
 * budget (deferred) — callers decide their fate: the clustered layout re-anchors them
 * at true coords so nothing ever vanishes or drifts.
 */
export function layoutMarkersWithCollision(
  candidates: CollisionCandidate[],
  mapZoom: number,
  tier?: DiscoveryDensityTier,
  options?: CollisionLayoutOptions,
): { placed: PlacedMarker[]; deferredIds: string[] } {
  const maxNudgePx = maxNudgePxForZoom(mapZoom, tier, options?.latitudeDeg ?? 0);
  const offsets = spiralOffsets(maxNudgePx);
  const placedScreens: ScreenPoint[] = [];
  const placed: PlacedMarker[] = [];
  const deferredIds: string[] = [];

  const queue = options?.preserveAtAnchor?.length
    ? placePreserveAtAnchor(candidates, options.preserveAtAnchor, placedScreens, placed)
    : candidates;

  for (const candidate of queue) {
    let chosen: ScreenPoint | null = null;
    let offset = false;

    const stickyOffset = options?.stickyOffsets?.get(candidate.id);
    // A reused offset must honor THIS zoom's budget: a 100px offset assigned at city
    // zoom is hundreds of km at globe zoom, so carrying it across a zoom-out would
    // reintroduce the ocean drift the budget exists to prevent.
    if (stickyOffset && Math.hypot(stickyOffset.x, stickyOffset.y) <= maxNudgePx) {
      const stickyPoint = {
        x: candidate.anchor.x + stickyOffset.x,
        y: candidate.anchor.y + stickyOffset.y,
      };
      if (!collides(stickyPoint, placedScreens)) {
        chosen = stickyPoint;
        offset = stickyOffset.x !== 0 || stickyOffset.y !== 0;
      }
    }

    for (const delta of offsets) {
      if (chosen) break;
      const point = {
        x: candidate.anchor.x + delta.x,
        y: candidate.anchor.y + delta.y,
      };
      if (!collides(point, placedScreens)) {
        chosen = point;
        offset = delta.x !== 0 || delta.y !== 0;
        break;
      }
    }

    if (!chosen) {
      deferredIds.push(candidate.id);
      continue;
    }

    placedScreens.push(chosen);
    placed.push({ id: candidate.id, screen: chosen, offset });
  }

  return { placed, deferredIds };
}

/** Unit-test helper: minimum center distance between placed markers. */
export function minCenterDistancePx(placed: PlacedMarker[]): number {
  let min = Infinity;
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      min = Math.min(min, distance(placed[i].screen, placed[j].screen));
    }
  }
  return min === Infinity ? Infinity : min;
}
