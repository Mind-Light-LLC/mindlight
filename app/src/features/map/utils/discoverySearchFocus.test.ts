import { describe, expect, it } from 'vitest';
import { getDiscoverySearchFocus } from './discoverySearchFocus';
import { ZOOM_FOR_TIER } from './discoveryMapManifest';
import type { DiscoveryNonprofit } from '../types';

const org = (id: string, lat: number | null, lng: number | null): DiscoveryNonprofit =>
  ({ id, name: id, latitude: lat, longitude: lng }) as unknown as DiscoveryNonprofit;

describe('getDiscoverySearchFocus', () => {
  it('returns null when nothing carries usable coordinates', () => {
    expect(getDiscoverySearchFocus([])).toBeNull();
    expect(getDiscoverySearchFocus([org('a', null, null)])).toBeNull();
  });

  it('frames a single match one tier out rather than at street level', () => {
    const focus = getDiscoverySearchFocus([org('a', 33.8492, -118.3884)]);
    expect(focus).toEqual({ center: [-118.3884, 33.8492], zoom: ZOOM_FOR_TIER.regional });
  });

  it('centres on the midpoint of two matches', () => {
    const focus = getDiscoverySearchFocus([
      org('redondo', 33.8492, -118.3884),
      org('seal', 33.7414, -118.0948),
    ]);
    expect(focus?.center[0]).toBeCloseTo(-118.2416, 3);
    expect(focus?.center[1]).toBeCloseTo(33.7953, 3);
  });

  it('zooms further out for a wider spread', () => {
    const tight = getDiscoverySearchFocus([org('a', 33.8, -118.3), org('b', 33.7, -118.1)]);
    const wide = getDiscoverySearchFocus([org('a', 33.8, -118.3), org('b', 40.7, -74.0)]);
    expect(tight!.zoom).toBeGreaterThan(wide!.zoom);
  });

  it('never exceeds the tier zoom bounds', () => {
    const worldwide = getDiscoverySearchFocus([org('a', -33.9, 151.2), org('b', 55.7, -3.2)]);
    expect(worldwide!.zoom).toBeGreaterThanOrEqual(ZOOM_FOR_TIER.global);
    expect(worldwide!.zoom).toBeLessThanOrEqual(ZOOM_FOR_TIER.local);

    const coincident = getDiscoverySearchFocus([org('a', 33.8, -118.3), org('b', 33.8, -118.3)]);
    expect(coincident!.zoom).toBeLessThanOrEqual(ZOOM_FOR_TIER.local);
  });

  it('ignores members without coordinates instead of dropping the whole set', () => {
    const focus = getDiscoverySearchFocus([org('a', null, null), org('b', 33.8492, -118.3884)]);
    expect(focus?.center).toEqual([-118.3884, 33.8492]);
  });
});
