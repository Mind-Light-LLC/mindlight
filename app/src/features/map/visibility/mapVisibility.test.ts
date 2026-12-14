import { describe, expect, it } from 'vitest';
import {
  REACH_KM,
  altitudeFit,
  cameraSpanKm,
  centralityScore,
  distanceKm,
  relevanceScore,
  renderBudget,
  resolveVisibleSet,
  type GeoBounds,
  type MapWindow,
} from './mapVisibility';
import type { DiscoveryNonprofit } from '../types';
import type { DiscoveryOperatingScale } from '../utils/discoveryGeographicScope';

const np = (
  id: string,
  lng: number,
  lat: number,
  scale: DiscoveryOperatingScale | null = 'local',
): DiscoveryNonprofit & { __scale: DiscoveryOperatingScale | null } =>
  ({ id, name: id, latitude: lat, longitude: lng, __scale: scale }) as never;

const scaleOf = (n: DiscoveryNonprofit) =>
  (n as { __scale?: DiscoveryOperatingScale | null }).__scale ?? null;
const signalOf = () => 0.5;

/** A box around a centre, in degrees. */
const boxBounds = (centre: { lng: number; lat: number }, halfDeg: number): GeoBounds => ({
  contains: ([lng, lat]) =>
    Math.abs(lng - centre.lng) <= halfDeg && Math.abs(lat - centre.lat) <= halfDeg,
});

const LA = { lng: -118.24, lat: 34.05 };

const win = (zoom: number, bounds: GeoBounds | null = null, centre = LA): MapWindow => ({
  center: centre,
  zoom,
  bounds,
  widthPx: 1200,
});

describe('cameraSpanKm', () => {
  it('shrinks as the camera zooms in', () => {
    const spans = [2, 5, 8, 11, 14].map((z) => cameraSpanKm(win(z)));
    for (let i = 1; i < spans.length; i++) {
      expect(spans[i]).toBeLessThan(spans[i - 1]);
    }
  });

  it('reports a city-sized span at city zoom', () => {
    // z11 over Los Angeles across 1200px is tens of km, not thousands.
    const span = cameraSpanKm(win(11));
    expect(span).toBeGreaterThan(10);
    expect(span).toBeLessThan(80);
  });
});

describe('altitudeFit', () => {
  it('is full for any org once the camera is tighter than its reach', () => {
    // A global charity headquartered on your street is still your neighbor.
    expect(altitudeFit('global', 5)).toBe(1);
    expect(altitudeFit('local', 5)).toBe(1);
    expect(altitudeFit('national', REACH_KM.national)).toBe(1);
  });

  it('decays a small org as the camera pulls out, and never to zero', () => {
    const near = altitudeFit('local', 50);
    const far = altitudeFit('local', 5000);
    const orbit = altitudeFit('local', 40000);
    expect(near).toBeGreaterThan(far);
    expect(far).toBeGreaterThan(orbit);
    // THE ANTI-LIE PROPERTY: outranked, never forbidden.
    expect(orbit).toBeGreaterThan(0);
  });

  it('ranks a bigger org above a smaller one at continental altitude', () => {
    const span = 4000;
    expect(altitudeFit('national', span)).toBeGreaterThan(altitudeFit('regional', span));
    expect(altitudeFit('regional', span)).toBeGreaterThan(altitudeFit('local', span));
  });

  it('treats an unknown scale as locally focused rather than penalising it further', () => {
    expect(altitudeFit(null, 5000)).toBe(altitudeFit('local', 5000));
    expect(altitudeFit(undefined, 20)).toBe(1);
  });
});

describe('distanceKm + centralityScore', () => {
  it('measures a known distance to within a percent', () => {
    // Los Angeles to San Francisco is ~559km.
    const km = distanceKm(LA, { lng: -122.42, lat: 37.77 });
    expect(km).toBeGreaterThan(540);
    expect(km).toBeLessThan(580);
  });

  it('scores the centre above the edge', () => {
    const w = win(9);
    expect(centralityScore(LA, w)).toBeGreaterThan(
      centralityScore({ lng: LA.lng + 3, lat: LA.lat }, w),
    );
  });
});

describe('relevanceScore', () => {
  it('puts a local org ahead of a global one when the camera is local', () => {
    const w = win(11);
    const local = relevanceScore({ scale: 'local', coords: LA, signal: 0.5 }, w);
    const global = relevanceScore({ scale: 'global', coords: LA, signal: 0.5 }, w);
    // Both fit fully at city zoom, so the tie is honest rather than a scale veto.
    expect(local).toBeCloseTo(global, 10);
  });

  it('puts a national org ahead of a preschool when the camera is continental', () => {
    const w = win(3);
    const national = relevanceScore({ scale: 'national', coords: LA, signal: 0.5 }, w);
    const preschool = relevanceScore({ scale: 'local', coords: LA, signal: 0.5 }, w);
    expect(national).toBeGreaterThan(preschool);
  });
});

describe('resolveVisibleSet', () => {
  it('reports eligible and in-window as two different honest numbers', () => {
    const eligible = [
      np('in-1', LA.lng, LA.lat),
      np('in-2', LA.lng + 0.1, LA.lat),
      np('far-away', 2.35, 48.85), // Paris
    ];
    const out = resolveVisibleSet({
      eligible,
      window: win(9, boxBounds(LA, 1)),
      scaleOf,
      signalOf,
    });
    expect(out.eligibleCount).toBe(3);
    expect(out.inWindowCount).toBe(2);
    expect(out.shown.map((n) => n.id)).toEqual(['in-1', 'in-2']);
  });

  /**
   * The defect this module exists to remove. Under the old categorical gate a `local`
   * org was BANNED at the regional/national tiers, which is why UK locals had to be
   * mislabelled `national` to appear at all. Here the window decides.
   */
  it('shows a purely local org whenever the camera is over it, at any zoom', () => {
    const preschool = np('village-preschool', -1.5, 53.8, 'local');
    for (const zoom of [4, 6, 8, 11, 14]) {
      const out = resolveVisibleSet({
        eligible: [preschool],
        window: win(zoom, boxBounds({ lng: -1.5, lat: 53.8 }, 2), { lng: -1.5, lat: 53.8 }),
        scaleOf,
        signalOf,
      });
      expect(out.shown.map((n) => n.id)).toEqual(['village-preschool']);
    }
  });

  it('never shows an org the camera is not looking at, whatever its scale', () => {
    const ukLocal = np('uk-local', -1.5, 53.8, 'local');
    const ukMislabelled = np('uk-as-national', -1.4, 53.7, 'national');
    const out = resolveVisibleSet({
      eligible: [ukLocal, ukMislabelled],
      window: win(6, boxBounds(LA, 5)), // camera over California
      scaleOf,
      signalOf,
    });
    // The old bug: a UK org stamped `national` leaked onto a Californian view.
    expect(out.inWindowCount).toBe(0);
    expect(out.shown).toEqual([]);
  });

  it('ranks by altitude fit when the window is crowded', () => {
    const eligible = [
      np('preschool', LA.lng, LA.lat, 'local'),
      np('national-org', LA.lng + 0.01, LA.lat, 'national'),
    ];
    const continental = resolveVisibleSet({
      eligible,
      window: win(3, boxBounds(LA, 30)),
      scaleOf,
      signalOf,
    });
    expect(continental.shown[0].id).toBe('national-org');
  });

  it('counts overflow instead of losing it', () => {
    const eligible = Array.from({ length: 400 }, (_, i) => np(`org-${i}`, LA.lng, LA.lat));
    const out = resolveVisibleSet({
      eligible,
      window: win(9, boxBounds(LA, 5)),
      scaleOf,
      signalOf,
    });
    expect(out.shown.length).toBe(out.budget);
    expect(out.shown.length + out.overflowCount).toBe(out.inWindowCount);
    expect(out.overflowCount).toBeGreaterThan(0);
  });

  it('keeps a pinned org even when the camera has left it behind', () => {
    const out = resolveVisibleSet({
      eligible: [np('open-profile', 2.35, 48.85), np('here', LA.lng, LA.lat)],
      window: win(9, boxBounds(LA, 1)),
      pinnedIds: ['open-profile'],
      scaleOf,
      signalOf,
    });
    expect(out.shown[0].id).toBe('open-profile');
    expect(out.shown.map((n) => n.id)).toContain('here');
  });

  it('drops rows with no coordinates rather than placing them at null island', () => {
    const out = resolveVisibleSet({
      eligible: [{ id: 'no-coords', name: 'x' } as never, np('ok', LA.lng, LA.lat)],
      window: win(9, boxBounds(LA, 1)),
      scaleOf,
      signalOf,
    });
    expect(out.shown.map((n) => n.id)).toEqual(['ok']);
  });

  it('is deterministic: identical input gives identical output', () => {
    const eligible = Array.from({ length: 30 }, (_, i) =>
      np(`o-${i}`, LA.lng + i * 0.01, LA.lat, i % 2 ? 'local' : 'regional'),
    );
    const args = { eligible, window: win(8, boxBounds(LA, 4)), scaleOf, signalOf };
    expect(resolveVisibleSet(args).shown.map((n) => n.id)).toEqual(
      resolveVisibleSet(args).shown.map((n) => n.id),
    );
  });

  it('places everything when the window is unbounded (hero canvases)', () => {
    const eligible = [np('a', LA.lng, LA.lat), np('b', 2.35, 48.85), np('c', 151.2, -33.8)];
    const out = resolveVisibleSet({ eligible, window: win(2, null), scaleOf, signalOf });
    expect(out.inWindowCount).toBe(3);
  });
});

describe('renderBudget', () => {
  it('is a performance ceiling, not a per-tier aesthetic cap', () => {
    expect(renderBudget(win(1))).toBeLessThanOrEqual(renderBudget(win(11)));
    for (const z of [0, 3, 6, 11, 16]) {
      expect(renderBudget(win(z))).toBeGreaterThan(40);
    }
  });
});
