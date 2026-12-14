import { describe, expect, it } from 'vitest';
import { layoutMarkersWithCollision, minCenterDistancePx } from './discoveryMarkerCollision';
import { MIN_MARKER_CENTER_DISTANCE_PX, maxNudgePxForZoom } from './discoveryMapManifest';

describe('discoveryMarkerCollision', () => {
  it('keeps every placed marker at its true anchor, at street zoom', () => {
    const candidates = [
      { id: 'a', anchor: { x: 100, y: 100 } },
      { id: 'b', anchor: { x: 110, y: 100 } },
      { id: 'c', anchor: { x: 200, y: 200 } },
    ];
    // Under anchor strict the budget is 0 at every zoom, so 'b' (10px from 'a')
    // cannot be spread away from its coordinates: it defers and the caller
    // re-anchors it. Non-overlapping 'c' places untouched.
    const { placed, deferredIds } = layoutMarkersWithCollision(candidates, 12, 'local');
    expect(deferredIds).toEqual(['b']);
    for (const row of placed) {
      expect(row.offset).toBe(false);
    }
    expect(placed.find((p) => p.id === 'a')?.screen).toEqual({ x: 100, y: 100 });
    expect(placed.find((p) => p.id === 'c')?.screen).toEqual({ x: 200, y: 200 });
    // The gap guarantee still holds among the pins that DID place.
    expect(minCenterDistancePx(placed)).toBeGreaterThanOrEqual(MIN_MARKER_CENTER_DISTANCE_PX);
  });

  it('accounts for every candidate: placed + deferred equals input, nothing vanishes', () => {
    const candidates = Array.from({ length: 40 }, (_, i) => ({
      id: `p-${i}`,
      anchor: { x: 100, y: 100 },
    }));
    const { placed, deferredIds } = layoutMarkersWithCollision(candidates, 12, 'local');
    expect(placed.length + deferredIds.length).toBe(candidates.length);
    expect(placed.length).toBeGreaterThan(0);
    expect(deferredIds.length).toBeGreaterThan(0);
    expect(minCenterDistancePx(placed)).toBeGreaterThanOrEqual(MIN_MARKER_CENTER_DISTANCE_PX);
  });

  it('never places a pin beyond the ground-distance budget for the zoom', () => {
    const candidates = Array.from({ length: 20 }, (_, i) => ({
      id: `q-${i}`,
      anchor: { x: 300, y: 300 },
    }));
    for (const zoom of [10.5, 11, 12, 13]) {
      const budget = maxNudgePxForZoom(zoom, 'local', 34);
      const { placed } = layoutMarkersWithCollision(candidates, zoom, 'local', {
        latitudeDeg: 34,
      });
      for (const row of placed) {
        const magnitude = Math.hypot(row.screen.x - 300, row.screen.y - 300);
        expect(magnitude).toBeLessThanOrEqual(budget + 1e-9);
      }
    }
  });

  it('defers overlapping pins instead of nudging at ocean-drift zooms (budget 0)', () => {
    const candidates = Array.from({ length: 10 }, (_, i) => ({
      id: `p-${i}`,
      anchor: { x: 100, y: 100 },
    }));
    for (const zoom of [4, 5.4, 7, 9]) {
      const { placed, deferredIds } = layoutMarkersWithCollision(candidates, zoom, 'regional', {
        latitudeDeg: 34,
      });
      expect(placed.length).toBe(1);
      expect(placed[0].offset).toBe(false);
      expect(placed[0].screen).toEqual({ x: 100, y: 100 });
      expect(deferredIds.length).toBe(9);
    }
  });

  it('behaves identically at every latitude, because the budget no longer varies', () => {
    const candidates = [
      { id: 'a', anchor: { x: 100, y: 100 } },
      { id: 'b', anchor: { x: 104, y: 100 } },
    ];
    // Latitude used to change the budget (a km spans 2x the px at lat 60). With the
    // budget pinned at 0 it cannot, which is the point: nothing about a marker's
    // position depends on where the camera happens to be.
    for (const latitudeDeg of [0, 34, 60, 85]) {
      const out = layoutMarkersWithCollision(candidates, 10.4, 'local', { latitudeDeg });
      expect(out.deferredIds).toEqual(['b']);
      expect(out.placed).toHaveLength(1);
      expect(out.placed[0].screen).toEqual({ x: 100, y: 100 });
    }
  });

  /**
   * The regression guard for the reported defect: hold one set of anchors and sweep
   * the zoom. Every placement must be byte-identical, because a marker's position is
   * now a pure function of its coordinates.
   */
  it('places identically at every zoom: nothing moves when the camera moves', () => {
    const candidates = [
      { id: 'a', anchor: { x: 100, y: 100 } },
      { id: 'b', anchor: { x: 104, y: 100 } },
      { id: 'c', anchor: { x: 400, y: 400 } },
    ];
    const baseline = layoutMarkersWithCollision(candidates, 2, 'global', { latitudeDeg: 34 });
    for (const zoom of [4, 7, 9, 10.3, 11, 12, 13, 14, 16, 20]) {
      for (const tier of ['global', 'national', 'regional', 'local'] as const) {
        const out = layoutMarkersWithCollision(candidates, zoom, tier, { latitudeDeg: 34 });
        expect(out.placed).toEqual(baseline.placed);
        expect(out.deferredIds).toEqual(baseline.deferredIds);
      }
    }
  });

  it('preserves selected pin at true anchor before spreading others', () => {
    const candidates = [
      { id: 'a', anchor: { x: 100, y: 100 } },
      { id: 'b', anchor: { x: 108, y: 100 } },
      { id: 'c', anchor: { x: 112, y: 100 } },
    ];
    const { placed, deferredIds } = layoutMarkersWithCollision(candidates, 2, 'global', {
      preserveAtAnchor: ['c'],
    });
    const c = placed.find((row) => row.id === 'c');
    expect(c?.screen).toEqual({ x: 112, y: 100 });
    expect(c?.offset).toBe(false);
    expect(deferredIds).not.toContain('c');
  });

  it('reuses sticky offsets when still collision-free', () => {
    const candidates = [
      { id: 'a', anchor: { x: 100, y: 100 } },
      { id: 'b', anchor: { x: 200, y: 200 } },
    ];
    const first = layoutMarkersWithCollision(candidates, 12, 'local');
    const stickyOffsets = new Map(
      first.placed.map((row) => {
        const anchor = row.id === 'a' ? candidates[0].anchor : candidates[1].anchor;
        return [row.id, { x: row.screen.x - anchor.x, y: row.screen.y - anchor.y }];
      }),
    );
    const shifted = candidates.map((row) => ({
      ...row,
      anchor: { x: row.anchor.x + 12, y: row.anchor.y + 8 },
    }));
    const second = layoutMarkersWithCollision(shifted, 12, 'local', { stickyOffsets });
    for (const row of second.placed) {
      const anchor = row.id === 'a' ? shifted[0].anchor : shifted[1].anchor;
      expect(row.screen.x - anchor.x).toBe(stickyOffsets.get(row.id)?.x ?? 0);
      expect(row.screen.y - anchor.y).toBe(stickyOffsets.get(row.id)?.y ?? 0);
    }
  });

  it('drops a sticky offset that exceeds the current zoom budget (zoom-out honesty)', () => {
    // A 100px offset earned at city zoom would be hundreds of km at zoom 5. It must
    // not ride along when the camera zooms out past the honesty threshold.
    const candidates = [{ id: 'a', anchor: { x: 100, y: 100 } }];
    const stickyOffsets = new Map([['a', { x: 100, y: 0 }]]);
    const { placed } = layoutMarkersWithCollision(candidates, 5, 'regional', {
      stickyOffsets,
      latitudeDeg: 34,
    });
    expect(placed.length).toBe(1);
    expect(placed[0].screen).toEqual({ x: 100, y: 100 });
    expect(placed[0].offset).toBe(false);
  });
});
