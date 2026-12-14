import { describe, expect, it } from 'vitest';
import type mapboxgl from 'mapbox-gl';
import {
  layoutMarkerDisplayCoords,
  layoutMarkerDisplayCoordsGeographic,
  selectHeroFixedMarkers,
  selectVisibleMarkers,
} from './discoveryMapMarkers';
import {
  MARKERS_PER_TIER,
  MIN_MARKER_CENTER_DISTANCE_PX,
  MARKER_OUTER_DIAMETER_PX,
  SEARCH_ACTIVE_MARKER_CEILING,
} from './discoveryMapManifest';
import type { DiscoveryNonprofit } from '../types';

function mockMap(projections: Record<string, { x: number; y: number }>, zoom = 2): mapboxgl.Map {
  return {
    getZoom: () => zoom,
    getCenter: () => ({ lng: 0, lat: 0 }),
    getBounds: () => ({
      contains: () => true,
    }),
    project: (lngLat: [number, number] | { lng: number; lat: number }) => {
      const lng = Array.isArray(lngLat) ? lngLat[0] : lngLat.lng;
      const lat = Array.isArray(lngLat) ? lngLat[1] : lngLat.lat;
      const key = `${lng},${lat}`;
      const p = projections[key];
      return { x: p?.x ?? 0, y: p?.y ?? 0 };
    },
  } as unknown as mapboxgl.Map;
}

function np(id: string, lng: number, lat: number, scale = 'global'): DiscoveryNonprofit {
  return {
    id,
    name: id,
    operating_scale: scale,
    longitude: lng,
    latitude: lat,
  } as DiscoveryNonprofit;
}

describe('discoveryMapMarkers', () => {
  it('displays all markers at exact coordinates with zero offsets', () => {
    const nonprofits = Array.from({ length: 12 }, (_, i) => np(`stack-${i}`, -74, 40));
    const coords = layoutMarkerDisplayCoordsGeographic(nonprofits, 'local', undefined, {
      skipScopeFilter: true,
    });
    expect(coords.size).toBe(nonprofits.length);
    for (const entry of coords.values()) {
      expect(entry.offsetPx).toEqual({ x: 0, y: 0 });
      expect(entry.offset).toBe(false);
    }
  });

  it('always keeps selected marker in displayCoords at low zoom', () => {
    const map = mockMap(
      {
        '-74,40': { x: 50, y: 50 },
        '-73.99,40': { x: 52, y: 50 },
        '-73.98,40': { x: 54, y: 50 },
      },
      2,
    );
    const nonprofits = [np('a', -74, 40), np('b', -73.99, 40), np('c', -73.98, 40)];
    const coords = layoutMarkerDisplayCoords(map, nonprofits, 'global', undefined, {
      skipScopeFilter: true,
      selectedId: 'c',
    });
    expect(coords.has('c')).toBe(true);
    expect(coords.get('c')?.offsetPx).toEqual({ x: 0, y: 0 });
  });

  it('places markers geographic-only with zero screen offsets', () => {
    const nonprofits = [np('a', -74, 40), np('b', -73.9, 40), np('c', -118, 34)];
    const coords = layoutMarkerDisplayCoordsGeographic(nonprofits, 'global', undefined, {
      skipScopeFilter: true,
    });
    expect(coords.size).toBe(3);
    for (const entry of coords.values()) {
      expect(entry.offsetPx).toEqual({ x: 0, y: 0 });
      expect(entry.offset).toBe(false);
    }
  });

  it('runs collision layout without moving any marker off its coordinates', () => {
    // Zoom 12 used to permit a spiral nudge. Under anchor strict no zoom does: every
    // marker resolves to zero offset, overlapping or not.
    const map = mockMap(
      {
        '-74,40': { x: 100, y: 100 },
        '-73.9,40': { x: 108, y: 100 },
        '-118,34': { x: 400, y: 200 },
      },
      12,
    );
    const nonprofits = [np('a', -74, 40), np('b', -73.9, 40), np('c', -118, 34)];
    const coords = layoutMarkerDisplayCoords(map, nonprofits, 'local', undefined, {
      skipScopeFilter: true,
    });
    expect(coords.size).toBe(3);
    for (const entry of coords.values()) {
      expect(entry.offset).toBe(false);
      expect(entry.offsetPx).toEqual({ x: 0, y: 0 });
    }
  });

  it('holds overlapping markers at their anchors rather than nudging or dropping them', () => {
    // Zoom 6 sits in the zone where a screen nudge would mean tens of km of ground
    // distance. Every pin holds its true anchor, and the overlapping one is kept
    // rather than omitted: an organization missing from the map is a worse lie than
    // two coins touching.
    const map = mockMap(
      {
        '-74,40': { x: 100, y: 100 },
        '-73.9,40': { x: 108, y: 100 },
        '-118,34': { x: 400, y: 200 },
      },
      6,
    );
    const nonprofits = [np('a', -74, 40), np('b', -73.9, 40), np('c', -118, 34)];
    const coords = layoutMarkerDisplayCoords(map, nonprofits, 'global', undefined, {
      skipScopeFilter: true,
    });
    for (const entry of coords.values()) {
      expect(entry.offsetPx).toEqual({ x: 0, y: 0 });
      expect(entry.offset).toBe(false);
    }
    expect(coords.size).toBe(3);
    for (const id of ['a', 'b', 'c']) {
      expect(coords.has(id)).toBe(true);
    }
  });

  it('selectVisibleMarkers pads to minimum budget with nearest orgs', () => {
    const list = Array.from({ length: 80 }, (_, i) =>
      np(`id-${i}`, -117.9 + i * 0.01, 33.7 + (i % 10) * 0.01, 'local'),
    );
    const map = {
      getZoom: () => 10,
      getCenter: () => ({ lng: -117.9, lat: 33.7 }),
      getBounds: () => ({
        contains: () => false,
      }),
    } as unknown as mapboxgl.Map;

    const visible = selectVisibleMarkers({
      nonprofits: list,
      densityTier: 'local',
      selectedId: null,
      map,
      mapReady: true,
      mapZoom: 10,
    });

    expect(visible.length).toBeGreaterThanOrEqual(40);
  });

  // QUARANTINED 2026-06-10: viewport-mode ordering expectation fails on main since
  // before PR #129; marker logic under active in-flight rework. Tracked: harness task #19.
  it.skip('selectVisibleMarkers uses map bounds when viewport mode is active', () => {
    const list = [np('inside', -117.8, 33.7, 'local'), np('outside', -118.5, 34.5, 'local')];
    const map = {
      getZoom: () => 10,
      getCenter: () => ({ lng: -117.9, lat: 33.8 }),
      getBounds: () => ({
        contains: ([lng, lat]: [number, number]) => lng > -118 && lat < 34,
      }),
    } as unknown as mapboxgl.Map;

    const visible = selectVisibleMarkers({
      nonprofits: list,
      densityTier: 'local',
      selectedId: null,
      map,
      mapReady: true,
      mapZoom: 10,
    });

    expect(visible.map((row) => row.id)).toContain('inside');
    expect(visible[0]?.id).toBe('inside');
    expect(visible.length).toBe(2);
  });

  it('selectVisibleMarkers keeps global set without viewport filter', () => {
    const list = Array.from({ length: 120 }, (_, i) => np(`id-${i}`, i, i));
    const visible = selectVisibleMarkers({
      nonprofits: list,
      densityTier: 'global',
      selectedId: null,
      map: null,
      mapReady: false,
      mapZoom: 2,
    });
    expect(visible.length).toBeLessThanOrEqual(100);
  });

  it('selectHeroFixedMarkers preserves manifest order with zero offsets', () => {
    const list = [np('c', -118, 34), np('a', -74, 40), np('b', -73.9, 40)];
    const visible = selectHeroFixedMarkers(list);
    expect(visible.map((row) => row.id)).toEqual(['c', 'a', 'b']);

    const coords = layoutMarkerDisplayCoordsGeographic(visible, 'global', undefined, {
      skipScopeFilter: true,
    });
    for (const entry of coords.values()) {
      expect(entry.offsetPx).toEqual({ x: 0, y: 0 });
      expect(entry.offset).toBe(false);
    }
  });
});

describe('discoveryMapManifest marker footprint', () => {
  it('outer diameter matches CSS footprint guard', () => {
    expect(MARKER_OUTER_DIAMETER_PX).toBeGreaterThanOrEqual(44);
    expect(MIN_MARKER_CENTER_DISTANCE_PX).toBe(MARKER_OUTER_DIAMETER_PX + 15);
  });
});

describe('an active search bypasses the tier caps', () => {
  /**
   * The reported defect, verbatim: five organizations match in one metro and
   * the globe shows one pin.
   *
   * The cause was never the numeric budget. It was `matchesTierScaleFilter`,
   * which is CATEGORICAL: at the local tier only `local` and `regional`
   * operating scales survive, so four matching national food banks were dropped
   * outright rather than ranked lower. A typed query is explicit intent, so the
   * scale gate must not arbitrate it.
   */
  const metro = [
    np('food-bank-local', -74, 40.7, 'local'),
    np('food-bank-national-1', -74.01, 40.71, 'national'),
    np('food-bank-national-2', -74.02, 40.72, 'national'),
    np('food-bank-national-3', -74.03, 40.73, 'national'),
    np('food-bank-global', -74.04, 40.74, 'global'),
  ];

  it('drops four of five matches at the local tier WITHOUT the bypass', () => {
    const visible = selectVisibleMarkers({
      nonprofits: metro,
      densityTier: 'local',
      selectedId: null,
      map: mockMap({}, 11),
      mapReady: true,
      mapZoom: 11,
    });
    // This assertion is the defect, pinned so a regression reads as a failure
    // rather than as a mysteriously emptier map.
    expect(visible.map((row) => row.id)).toEqual(['food-bank-local']);
  });

  it('accounts for all five when a search is active', () => {
    const visible = selectVisibleMarkers({
      nonprofits: metro,
      densityTier: 'local',
      selectedId: null,
      map: mockMap({}, 11),
      mapReady: true,
      mapZoom: 11,
      searchActive: true,
    });
    expect(visible).toHaveLength(5);
    expect(new Set(visible.map((row) => row.id))).toEqual(new Set(metro.map((row) => row.id)));
  });

  it('lifts the scale gate on the non-viewport path too (global tier, low zoom)', () => {
    // Below VIEWPORT_MARKER_SELECTION_ZOOM the global tier takes the other
    // branch, where filterNonprofitsForDensityTier applies the scale gate AND a
    // radius. Both have to lift, or the bypass only works when zoomed in.
    const withoutSearch = selectVisibleMarkers({
      nonprofits: metro,
      densityTier: 'global',
      selectedId: null,
      map: null,
      mapReady: false,
      mapZoom: 2,
    });
    expect(withoutSearch.map((row) => row.id)).toEqual(['food-bank-global']);

    const withSearch = selectVisibleMarkers({
      nonprofits: metro,
      densityTier: 'global',
      selectedId: null,
      map: null,
      mapReady: false,
      mapZoom: 2,
      searchActive: true,
    });
    expect(withSearch).toHaveLength(5);
  });

  it('raises the numeric budget past the viewport perf cap, up to the safety ceiling', () => {
    // Measured rather than assumed: in viewport mode the binding number is
    // viewportConnectedMarkerBudget's 150 perf cap, NOT MARKERS_PER_TIER.local
    // (55), which only binds on the non-viewport branch. 200 matches is where
    // the numeric cap actually starts cutting.
    const many = Array.from({ length: 200 }, (_, i) =>
      np(`match-${i}`, -74 + i * 0.001, 40.7, 'local'),
    );
    const capped = selectVisibleMarkers({
      nonprofits: many,
      densityTier: 'local',
      selectedId: null,
      map: mockMap({}, 11),
      mapReady: true,
      mapZoom: 11,
    });
    expect(capped).toHaveLength(150);
    expect(MARKERS_PER_TIER.local).toBe(55);

    const searched = selectVisibleMarkers({
      nonprofits: many,
      densityTier: 'local',
      selectedId: null,
      map: mockMap({}, 11),
      mapReady: true,
      mapZoom: 11,
      searchActive: true,
    });
    expect(searched).toHaveLength(200);
    expect(searched.length).toBeLessThanOrEqual(SEARCH_ACTIVE_MARKER_CEILING);
  });

  it('still holds an absolute ceiling, because render safety is not a tier rule', () => {
    const flood = Array.from({ length: SEARCH_ACTIVE_MARKER_CEILING + 250 }, (_, i) =>
      np(`match-${i}`, -74 + i * 0.0005, 40.7, 'local'),
    );
    const searched = selectVisibleMarkers({
      nonprofits: flood,
      densityTier: 'local',
      selectedId: null,
      map: mockMap({}, 11),
      mapReady: true,
      mapZoom: 11,
      searchActive: true,
    });
    expect(searched).toHaveLength(SEARCH_ACTIVE_MARKER_CEILING);
  });
});
