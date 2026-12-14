import { describe, expect, it } from 'vitest';
import {
  layoutClusteredDisplayCoords,
  type ClusterLayoutMapLike,
  type ClusteredMarkerLayout,
} from './discoveryClusterLayout';
import { buildDiscoveryClusterIndex } from './discoveryClustering';
import { maxNudgePxForZoom, pixelsPerKmAtZoom, ZOOM_FOR_TIER } from './discoveryMapManifest';
import type { DiscoveryNonprofit } from '../types';

/** Real Web Mercator projection at a fixed zoom — same space Mapbox GL projects into. */
function mercatorMap(zoom: number, center: { lng: number; lat: number }): ClusterLayoutMapLike {
  const worldPx = 512 * Math.pow(2, zoom);
  return {
    getZoom: () => zoom,
    getCenter: () => center,
    project: ([lng, lat]: [number, number]) => {
      const x = ((lng + 180) / 360) * worldPx;
      const sinLat = Math.sin((lat * Math.PI) / 180);
      const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * worldPx;
      return { x, y };
    },
  };
}

function np(id: string, lng: number, lat: number, category = 'Environment'): DiscoveryNonprofit {
  return { id, name: id, category, longitude: lng, latitude: lat } as DiscoveryNonprofit;
}

/** Santa Monica-ish coastal pack: the exact shape that used to drift into the Pacific. */
function coastalPack(count: number, prefix = 'sm'): DiscoveryNonprofit[] {
  return Array.from({ length: count }, (_, i) =>
    np(`${prefix}-${i}`, -118.49 + (i % 4) * 0.004, 34.01 + Math.floor(i / 4) * 0.004),
  );
}

/**
 * Dense San Francisco metro pack: `count` orgs in a ~3km box — the cluster shape that
 * a landed LOCAL camera sees, and the one that collapsed into a single "+N" coin under
 * the buggy maxZoom (the adf69c10d defect).
 */
function metroPack(count: number, prefix = 'sf'): DiscoveryNonprofit[] {
  return Array.from({ length: count }, (_, i) =>
    np(`${prefix}-${i}`, -122.42 + (i % 5) * 0.002, 37.78 + Math.floor(i / 5) * 0.002),
  );
}

function representedOrgCount(layout: ClusteredMarkerLayout): number {
  return layout.points.size + layout.clusters.reduce((sum, c) => sum + c.count, 0);
}

const SM_CENTER = { lng: -118.49, lat: 34.01 };
const SF_CENTER = { lng: -122.42, lat: 37.78 };

describe('layoutClusteredDisplayCoords', () => {
  it('accounts for every org at ocean-drift zoom: placed + clustered equals total', () => {
    const orgs = [...coastalPack(12), np('phx', -112.07, 33.45), np('sea', -122.33, 47.6)];
    const index = buildDiscoveryClusterIndex(orgs);
    const layout = layoutClusteredDisplayCoords(mercatorMap(5, SM_CENTER), index, 'regional');

    expect(representedOrgCount(layout)).toBe(orgs.length);
    expect(layout.clusters.length).toBeGreaterThan(0);
  });

  it('renders every unit at its true anchor at ocean-drift zooms (zero offsets)', () => {
    const orgs = [...coastalPack(12), np('phx', -112.07, 33.45)];
    const index = buildDiscoveryClusterIndex(orgs);
    for (const zoom of [4, 5.4, 7]) {
      const layout = layoutClusteredDisplayCoords(mercatorMap(zoom, SM_CENTER), index, 'regional');
      for (const point of layout.points.values()) {
        expect(point.offsetPx).toEqual({ x: 0, y: 0 });
        expect(point.offset).toBe(false);
      }
      for (const cluster of layout.clusters) {
        expect(cluster.display.offsetPx).toEqual({ x: 0, y: 0 });
      }
      expect(representedOrgCount(layout)).toBe(orgs.length);
    }
  });

  it('anchors cluster coins inside their members bounding box, never out at sea', () => {
    const pack = coastalPack(12);
    const index = buildDiscoveryClusterIndex(pack);
    const layout = layoutClusteredDisplayCoords(mercatorMap(5, SM_CENTER), index, 'regional');

    const lngs = pack.map((o) => o.longitude as number);
    const lats = pack.map((o) => o.latitude as number);
    for (const cluster of layout.clusters) {
      expect(cluster.display.lng).toBeGreaterThanOrEqual(Math.min(...lngs));
      expect(cluster.display.lng).toBeLessThanOrEqual(Math.max(...lngs));
      expect(cluster.display.lat).toBeGreaterThanOrEqual(Math.min(...lats));
      expect(cluster.display.lat).toBeLessThanOrEqual(Math.max(...lats));
      expect(cluster.expansionZoom).toBeGreaterThan(5);
    }
  });

  it('splits into individual pins past cluster max zoom with budget-bounded offsets', () => {
    const orgs = coastalPack(12, 'split');
    const index = buildDiscoveryClusterIndex(orgs);
    const zoom = 15;
    const layout = layoutClusteredDisplayCoords(mercatorMap(zoom, SM_CENTER), index, 'local');

    expect(layout.clusters).toEqual([]);
    expect(layout.points.size).toBe(orgs.length);

    const budget = maxNudgePxForZoom(zoom, 'local', SM_CENTER.lat);
    const pxPerKm = pixelsPerKmAtZoom(zoom, SM_CENTER.lat);
    for (const point of layout.points.values()) {
      const magnitude = Math.hypot(point.offsetPx.x, point.offsetPx.y);
      expect(magnitude).toBeLessThanOrEqual(budget + 1e-9);
      // The whole point of the budget: implied ground displacement stays under 2.5km.
      expect(magnitude / pxPerKm).toBeLessThanOrEqual(2.5 + 1e-9);
    }
  });

  it('re-anchors over-budget units at true coords instead of dropping them', () => {
    // 40 orgs at the IDENTICAL coordinate past cluster max zoom. None may vanish, and
    // under anchor strict none may be spread either: they stack at the one real place
    // they all occupy. Overlap here is the truth about the data.
    const orgs = Array.from({ length: 40 }, (_, i) => np(`stack-${i}`, -118.49, 34.01));
    const index = buildDiscoveryClusterIndex(orgs);
    const layout = layoutClusteredDisplayCoords(mercatorMap(17, SM_CENTER), index, 'local');

    expect(layout.points.size).toBe(orgs.length);
    for (const point of layout.points.values()) {
      expect(point.offset).toBe(false);
      expect(point.offsetPx).toEqual({ x: 0, y: 0 });
      expect(point.lng).toBe(-118.49);
      expect(point.lat).toBe(34.01);
    }
  });

  /**
   * The reported defect, at the layout level: sweep the zoom over a fixed pack and every
   * org that renders as a singleton must render at the same coordinates with no offset.
   * Cluster membership still changes with zoom (that is what clustering is), but nothing
   * that renders as a pin may move relative to the basemap.
   */
  it('never moves a singleton pin as the zoom changes', () => {
    const pack = coastalPack(12, 'sweep');
    const index = buildDiscoveryClusterIndex(pack);
    const seen = new Map<string, { lng: number; lat: number }>();

    for (const zoom of [4, 7, 9, 11, 13, 15, 17]) {
      const layout = layoutClusteredDisplayCoords(mercatorMap(zoom, SM_CENTER), index, 'local');
      for (const [id, point] of layout.points) {
        expect(point.offsetPx).toEqual({ x: 0, y: 0 });
        const prior = seen.get(id);
        if (prior) {
          expect(point.lng).toBe(prior.lng);
          expect(point.lat).toBe(prior.lat);
        }
        seen.set(id, { lng: point.lng, lat: point.lat });
      }
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('keeps a pinned (selected) org as its own pin at its true anchor', () => {
    const pack = coastalPack(9, 'rest');
    const selected = np('chosen', -118.488, 34.012);
    // Mirrors the hook: the selected org is excluded from the index and pinned.
    const index = buildDiscoveryClusterIndex(pack);
    const layout = layoutClusteredDisplayCoords(mercatorMap(5, SM_CENTER), index, 'regional', {
      pinnedPoints: [selected],
    });

    const chosen = layout.points.get('chosen');
    expect(chosen).toBeDefined();
    expect(chosen?.offsetPx).toEqual({ x: 0, y: 0 });
    expect(chosen?.offset).toBe(false);
    expect(chosen?.lng).toBe(-118.488);
    expect(representedOrgCount(layout)).toBe(pack.length + 1);
  });

  /**
   * Regression for adf69c10d: at the LOCAL dial preset (ZOOM_FOR_TIER.local, 10.75)
   * the layout floors the camera to 10 before querying supercluster. With the shipped
   * maxZoom the floored zoom must resolve the unclustered leaf tree, so every dense-metro
   * org renders as its own category-colored pin — not a "+N" coin that cannot even be
   * split by tapping (its expansion zoom lands past the 10.75 flight clamp). This builds
   * the index with the shipped constant (no override) and a pack dense enough to cluster
   * one level down — the exact combination no prior test constructed.
   */
  it('renders every dense-metro org as its own pin at the LOCAL camera preset', () => {
    const pack = metroPack(40);
    const index = buildDiscoveryClusterIndex(pack);

    // One zoom step below the floored LOCAL preset the pack still aggregates, so the
    // LOCAL split below is a real de-cluster, not a pack that never clusters.
    const justBelow = layoutClusteredDisplayCoords(
      mercatorMap(ZOOM_FOR_TIER.local - 1, SF_CENTER),
      index,
      'local',
    );
    expect(justBelow.clusters.length).toBeGreaterThan(0);

    // The fractional LOCAL preset floors to 10 inside the layout: every org is its own
    // point, no cluster coins, nothing dropped.
    const atLocal = layoutClusteredDisplayCoords(
      mercatorMap(ZOOM_FOR_TIER.local, SF_CENTER),
      index,
      'local',
    );
    expect(atLocal.clusters).toEqual([]);
    expect(atLocal.points.size).toBe(pack.length);
    expect(representedOrgCount(atLocal)).toBe(pack.length);
  });

  it('shows individual pins across the full LOCAL preset window [10, 11)', () => {
    const pack = metroPack(40);
    const index = buildDiscoveryClusterIndex(pack);
    // The contract spans the whole fractional window the LOCAL camera can occupy, not
    // just 10.75: every floor() === 10 zoom resolves the leaf tree.
    for (const zoom of [10, 10.25, 10.5, 10.75, 10.99]) {
      const layout = layoutClusteredDisplayCoords(mercatorMap(zoom, SF_CENTER), index, 'local');
      expect(layout.clusters).toEqual([]);
      expect(layout.points.size).toBe(pack.length);
    }
  });
});
