import { describe, expect, it } from 'vitest';
import {
  topCategoryShares,
  buildDiscoveryClusterIndex,
  type DiscoveryRenderUnit,
} from './discoveryClustering';
import { DISCOVERY_CLUSTER_MAX_ZOOM, ZOOM_FOR_TIER } from './discoveryMapManifest';
import type { DiscoveryNonprofit } from '../types';

const WORLD_BBOX: [number, number, number, number] = [-180, -85, 180, 85];

function np(id: string, lng: number, lat: number, category = 'Environment'): DiscoveryNonprofit {
  return { id, name: id, category, longitude: lng, latitude: lat } as DiscoveryNonprofit;
}

/** A tight pack of orgs around one city (San Pedro Sula-ish), all within ~1km. */
function densePack(count: number, category = 'Environment'): DiscoveryNonprofit[] {
  return Array.from({ length: count }, (_, i) =>
    np(`pack-${i}`, -88.02 + (i % 5) * 0.002, 15.5 + Math.floor(i / 5) * 0.002, category),
  );
}

function representedCount(units: DiscoveryRenderUnit[]): number {
  return units.reduce((sum, u) => sum + (u.kind === 'cluster' ? u.count : 1), 0);
}

describe('buildDiscoveryClusterIndex', () => {
  it('aggregates a dense pack into a cluster without dropping any org', () => {
    const orgs = densePack(10);
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1 });

    const lowZoom = index.getRenderUnits(WORLD_BBOX, 3);
    // Spiral-nudge dropped overflow pins; clustering keeps every org represented.
    expect(representedCount(lowZoom)).toBe(10);
    // Far out, the pack reads as fewer units than orgs (real aggregation, not a flower).
    expect(lowZoom.length).toBeLessThan(orgs.length);
    expect(lowZoom.some((u) => u.kind === 'cluster')).toBe(true);
  });

  it('splits into more units as you zoom in, and fully separates past maxZoom', () => {
    const orgs = densePack(12);
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1, maxZoom: 14 });

    const far = index.getRenderUnits(WORLD_BBOX, 3).length;
    const mid = index.getRenderUnits(WORLD_BBOX, 12).length;
    const past = index.getRenderUnits(WORLD_BBOX, 16);

    expect(mid).toBeGreaterThanOrEqual(far);
    // Beyond maxZoom every org is its own point — no aggregation, no data loss.
    expect(past.every((u) => u.kind === 'point')).toBe(true);
    expect(past.length).toBe(orgs.length);
  });

  /**
   * Regression for adf69c10d: the LOCAL dial preset camera zoom (10.75) is floored to 10
   * before reaching supercluster. supercluster's maxZoom is the LAST clustered level; the
   * unclustered leaf tree is maxZoom + 1. So with the shipped maxZoom the floored LOCAL
   * zoom (10) must equal maxZoom + 1, resolving the leaf tree — every org its own point.
   * The prior test above overrides maxZoom to 14 and checks zoom 16, which passes regardless
   * of the shipped constant; this one builds with the shipped value (no override) and queries
   * the exact floored fractional preset the dial drives — the combination no prior test made.
   */
  it('fully separates at the floored LOCAL camera zoom with the shipped maxZoom', () => {
    const orgs = densePack(40);
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1 });

    expect(Math.floor(ZOOM_FOR_TIER.local)).toBe(DISCOVERY_CLUSTER_MAX_ZOOM + 1);

    const atLocalPreset = index.getRenderUnits(WORLD_BBOX, Math.floor(ZOOM_FOR_TIER.local));
    expect(atLocalPreset.every((u) => u.kind === 'point')).toBe(true);
    expect(atLocalPreset.length).toBe(orgs.length);
    expect(representedCount(atLocalPreset)).toBe(orgs.length);

    // One level below the leaf tree still clusters, so this is a real split, not a no-op.
    const stillClustered = index.getRenderUnits(WORLD_BBOX, DISCOVERY_CLUSTER_MAX_ZOOM);
    expect(stillClustered.some((u) => u.kind === 'cluster')).toBe(true);
  });

  it('keeps a geographically isolated org as a singleton point', () => {
    const orgs = [...densePack(6), np('lonely', 100, -40)];
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1 });

    const units = index.getRenderUnits(WORLD_BBOX, 4);
    const lonely = units.find((u) => u.kind === 'point' && u.nonprofit.id === 'lonely');
    expect(lonely).toBeDefined();
    expect(representedCount(units)).toBe(orgs.length);
  });

  it('features the highest-priority member as the cluster face', () => {
    const orgs = densePack(5);
    const score = new Map(orgs.map((o, i) => [o.id, i === 3 ? 999 : i]));
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: (o) => score.get(o.id) ?? 0 });

    const cluster = index.getRenderUnits(WORLD_BBOX, 3).find((u) => u.kind === 'cluster');
    expect(cluster?.kind).toBe('cluster');
    if (cluster?.kind === 'cluster') {
      expect(cluster.dominant.id).toBe('pack-3');
    }
  });

  it('flags mixed-category clusters and leaves single-category clusters unmixed', () => {
    const mixed = [
      np('a', -88.02, 15.5, 'Environment'),
      np('b', -88.018, 15.5, 'Education'),
      np('c', -88.016, 15.5, 'Health'),
    ];
    const mixedCluster = buildDiscoveryClusterIndex(mixed, { scoreOf: () => 1 })
      .getRenderUnits(WORLD_BBOX, 3)
      .find((u) => u.kind === 'cluster');
    expect(mixedCluster?.kind === 'cluster' && mixedCluster.mixedCategory).toBe(true);

    const uniform = densePack(4, 'Environment');
    const uniformCluster = buildDiscoveryClusterIndex(uniform, { scoreOf: () => 1 })
      .getRenderUnits(WORLD_BBOX, 3)
      .find((u) => u.kind === 'cluster');
    expect(uniformCluster?.kind === 'cluster' && uniformCluster.mixedCategory).toBe(false);
  });

  it('exposes an expansion zoom and the cluster leaves for spiderfy', () => {
    const orgs = densePack(8);
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1 });
    const cluster = index.getRenderUnits(WORLD_BBOX, 3).find((u) => u.kind === 'cluster');
    expect(cluster?.kind).toBe('cluster');
    if (cluster?.kind === 'cluster') {
      const expansion = index.getExpansionZoom(cluster.clusterId);
      expect(typeof expansion).toBe('number');
      expect(expansion).toBeGreaterThan(0);

      const leaves = index.getLeafNonprofits(cluster.clusterId, 50);
      expect(leaves.length).toBe(cluster.count);
      leaves.forEach((leaf) => expect(orgs.some((o) => o.id === leaf.id)).toBe(true));
    }
  });

  it('skips orgs without valid coordinates', () => {
    const orgs = [
      np('ok', -88.02, 15.5),
      { id: 'bad', name: 'bad', category: 'Environment' } as DiscoveryNonprofit,
    ];
    const index = buildDiscoveryClusterIndex(orgs, { scoreOf: () => 1 });
    expect(representedCount(index.getRenderUnits(WORLD_BBOX, 10))).toBe(1);
  });
});

describe('category composition', () => {
  const orgAt = (id: string, category: string, lat: number, lng: number) =>
    ({ id, name: id, category, latitude: lat, longitude: lng }) as never;

  it('aggregates member category shares onto the cluster, largest first', () => {
    const index = buildDiscoveryClusterIndex(
      [
        orgAt('e1', 'Education', 37.0, -122.0),
        orgAt('e2', 'Education', 37.0005, -122.0005),
        orgAt('h1', 'Healthcare', 37.001, -122.001),
      ],
      { scoreOf: () => 1, minPoints: 2 },
    );
    const units = index.getRenderUnits([-180, -85, 180, 85], 0);
    const cluster = units.find((u) => u.kind === 'cluster');
    expect(cluster).toBeDefined();
    if (cluster?.kind !== 'cluster') throw new Error('expected cluster');
    expect(cluster.categoryShares[0]).toEqual({ category: 'Education', share: 2 / 3 });
    expect(cluster.categoryShares[1]).toEqual({ category: 'Healthcare', share: 1 / 3 });
  });

  it('topCategoryShares caps segments, drops empties, and survives zero totals', () => {
    expect(topCategoryShares({ A: 5, B: 3, C: 2, D: 1, E: 1 }, 12).length).toBe(4);
    expect(topCategoryShares({ '': 4, A: 1 }, 5)).toEqual([{ category: 'A', share: 0.2 }]);
    expect(topCategoryShares({}, 0)).toEqual([]);
  });
});
