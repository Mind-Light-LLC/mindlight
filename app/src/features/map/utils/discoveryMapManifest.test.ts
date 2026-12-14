import { describe, expect, it } from 'vitest';
import {
  DISCOVERY_ANCHOR_STRICT,
  DISCOVERY_CLUSTERING_ENABLED,
  DISCOVERY_CLUSTER_MAX_ZOOM,
  EARTH_CIRCUMFERENCE_KM,
  MARKER_OUTER_DIAMETER_PX,
  MAX_NUDGE_GROUND_KM,
  ZOOM_FOR_TIER,
  groundCappedNudgePx,
  markerBudgetForView,
  maxNudgePxForZoom,
  pixelsPerKmAtZoom,
  zoomPinBudget,
} from './discoveryMapManifest';
import type { DiscoveryDensityTier } from '../types';

describe('discoveryMapManifest', () => {
  it('ensures at least 40 pins at neighborhood zoom', () => {
    expect(markerBudgetForView('local', 9)).toBeGreaterThanOrEqual(40);
  });

  it('allows more pins at global tier and low zoom', () => {
    expect(markerBudgetForView('global', 2)).toBe(zoomPinBudget(2));
    expect(markerBudgetForView('global', 2)).toBeLessThanOrEqual(100);
  });

  it('keeps geographic clustering as the default density behavior', () => {
    // Deliberately locked: flipping this flag is the veto path back to spiral-nudge
    // collision and must be a conscious change (see the flag's comment), not drift.
    expect(DISCOVERY_CLUSTERING_ENABLED).toBe(true);
  });

  it('pins the cluster maxZoom so the LOCAL preset resolves the unclustered leaf tree', () => {
    // Deliberately locked: supercluster's maxZoom is the LAST clustered level; the
    // first unclustered (leaf) tree is maxZoom + 1. The cluster layout floors the
    // camera zoom before querying (Math.floor(10.75) === 10), so the floored LOCAL
    // preset must land on maxZoom + 1 — else dense metros render as "+N" coins at the
    // highest zoom the dial offers (the adf69c10d defect). See discoveryClusterLayout.
    expect(DISCOVERY_CLUSTER_MAX_ZOOM).toBe(9);
    expect(Math.floor(ZOOM_FOR_TIER.local)).toBe(DISCOVERY_CLUSTER_MAX_ZOOM + 1);
  });
});

describe('pixelsPerKmAtZoom (Web Mercator scale)', () => {
  it('matches the 512px world at zoom 0 on the equator', () => {
    expect(pixelsPerKmAtZoom(0, 0)).toBeCloseTo(512 / EARTH_CIRCUMFERENCE_KM, 6);
  });

  it('doubles per zoom level', () => {
    expect(pixelsPerKmAtZoom(5, 0) / pixelsPerKmAtZoom(4, 0)).toBeCloseTo(2, 9);
    expect(pixelsPerKmAtZoom(12.5, 34) / pixelsPerKmAtZoom(11.5, 34)).toBeCloseTo(2, 9);
  });

  it('scales with latitude: one km spans more pixels away from the equator', () => {
    // cos(60°) = 0.5, so a km at lat 60 covers exactly twice the pixels it does at lat 0.
    expect(pixelsPerKmAtZoom(10, 60) / pixelsPerKmAtZoom(10, 0)).toBeCloseTo(2, 9);
    expect(pixelsPerKmAtZoom(10, -60)).toBeCloseTo(pixelsPerKmAtZoom(10, 60), 9);
  });

  it('clamps latitude to the Web Mercator band instead of exploding at the poles', () => {
    expect(pixelsPerKmAtZoom(10, 90)).toBe(pixelsPerKmAtZoom(10, 85));
    expect(Number.isFinite(pixelsPerKmAtZoom(10, 90))).toBe(true);
  });
});

describe('maxNudgePxForZoom (anchor truth)', () => {
  const tiers: (DiscoveryDensityTier | undefined)[] = [
    undefined,
    'global',
    'national',
    'regional',
    'local',
  ];

  /**
   * The property the whole feature exists for: a marker's screen position is a pure
   * function of its coordinates and the camera, so nothing about it can change with
   * zoom. Zero budget at EVERY zoom is what makes that true.
   */
  it('is zero at every zoom, tier and latitude under anchor strict', () => {
    expect(DISCOVERY_ANCHOR_STRICT).toBe(true);
    for (const zoom of [0, 2, 4, 5.4, 7, 9, 10, 10.3, 11, 12, 13, 14, 16, 20]) {
      for (const lat of [0, 34, 37.7, 49, 60, 85]) {
        for (const tier of tiers) {
          expect(maxNudgePxForZoom(zoom, tier, lat)).toBe(0);
        }
      }
    }
  });
});

/**
 * The veto path (DISCOVERY_ANCHOR_STRICT = false). Kept under test because it is the
 * documented fallback, and because its math is the anti-ocean guarantee: if anyone
 * flips the flag back, drift must still be bounded rather than unbounded.
 */
describe('groundCappedNudgePx (veto path)', () => {
  const tiers: (DiscoveryDensityTier | undefined)[] = [
    undefined,
    'global',
    'national',
    'regional',
    'local',
  ];

  it('is zero across the ocean-drift zooms where offsets meant tens of km', () => {
    // The exact defect zone from 2026-08-12: coastal California packs at zoom 4-9
    // rendered pins over the Pacific. lat 0 is the strictest, 34/37.7 are LA/SF.
    for (const zoom of [2, 4, 5.4, 7, 9, 10]) {
      for (const lat of [0, 34, 37.7]) {
        for (const tier of tiers) {
          expect(groundCappedNudgePx(zoom, tier, lat)).toBe(0);
        }
      }
    }
  });

  it('stays zero below the one-marker-width threshold and wakes above it', () => {
    // Threshold: budget is 0 until one marker width (48px) fits inside the ground cap.
    expect(groundCappedNudgePx(10.2, 'local', 37.7)).toBe(0);
    const woken = groundCappedNudgePx(10.3, 'local', 37.7);
    expect(woken).toBeGreaterThan(0);
    // At the wake-up zoom the whole budget is barely more than one marker width.
    expect(woken).toBeGreaterThanOrEqual(MARKER_OUTER_DIAMETER_PX);
    expect(woken).toBeLessThan(MARKER_OUTER_DIAMETER_PX + 8);
  });

  it('never lets a nudge imply more ground distance than the honesty cap', () => {
    for (const zoom of [10.3, 10.5, 11, 11.75, 12, 13, 14, 16]) {
      for (const lat of [0, 34, 37.7, 49, 60]) {
        for (const tier of tiers) {
          const budgetPx = groundCappedNudgePx(zoom, tier, lat);
          const budgetKm = budgetPx / pixelsPerKmAtZoom(zoom, lat);
          expect(budgetKm).toBeLessThanOrEqual(MAX_NUDGE_GROUND_KM + 1e-9);
          expect(budgetPx).toBeLessThanOrEqual(120);
        }
      }
    }
  });

  it('recovers the legacy screen ceiling once the ground cap stops binding', () => {
    // z13 at LA latitude: 2.5km is ~315px, so the 120px screen ceiling is the cap.
    expect(groundCappedNudgePx(13, 'local', 34)).toBe(120);
  });

  /**
   * The defect this cell fixes, stated as a test of the OLD path: one held offset
   * lands in a different place on the ground at every zoom. Anchor strict makes the
   * offset zero, which is the only value with no such spread.
   */
  it('shows why a px offset cannot hold a position: same offset, different ground', () => {
    const held = 120;
    const groundMetres = (zoom: number) => (held / pixelsPerKmAtZoom(zoom, 34)) * 1000;
    expect(groundMetres(11)).toBeGreaterThan(3000);
    expect(groundMetres(16)).toBeLessThan(200);
    // Over that gesture the pin walks kilometres across the basemap.
    expect(groundMetres(11) - groundMetres(16)).toBeGreaterThan(3000);
  });
});
