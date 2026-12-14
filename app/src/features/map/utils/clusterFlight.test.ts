import { describe, expect, it, vi } from 'vitest';
import {
  CLUSTER_FLIGHT_PADDING_PX,
  clusterFlightTarget,
  resolveClusterFlightCamera,
} from './clusterFlight';
import { ZOOM_FOR_TIER } from './discoveryMapManifest';
import type { DiscoveryNonprofit } from '../types';

/** The feed stores `coordinates` as `[lat, lng]` (see `getNonprofitLatLng`). */
function org(id: string, lng: number, lat: number): DiscoveryNonprofit {
  return { id, name: id, coordinates: [lat, lng] } as unknown as DiscoveryNonprofit;
}

describe('clusterFlightTarget', () => {
  it('encloses every member and floors the landing at the expansion zoom', () => {
    const target = clusterFlightTarget(
      [org('a', -118.5, 34.0), org('b', -118.2, 34.1), org('c', -118.4, 33.9)],
      [-118.37, 34.0],
      7.3,
    );
    expect(target.bounds).toEqual([
      [-118.5, 33.9],
      [-118.2, 34.1],
    ]);
    expect(target.center).toEqual([-118.37, 34.0]);
    expect(target.minZoom).toBe(7.3);
    expect(target.maxZoom).toBe(ZOOM_FOR_TIER.local);
  });

  it('has no bounds when the members share one address, and never exceeds the local preset', () => {
    const target = clusterFlightTarget(
      [org('a', -73.98, 40.75), org('b', -73.98, 40.75)],
      [-73.98, 40.75],
      18,
    );
    expect(target.bounds).toBeNull();
    // A split zoom past the local preset is clamped: the local camera IS the floor there.
    expect(target.minZoom).toBe(ZOOM_FOR_TIER.local);
  });

  it('ignores members without coordinates rather than framing the origin', () => {
    const noCoords = { id: 'x', name: 'x', coordinates: null } as unknown as DiscoveryNonprofit;
    const target = clusterFlightTarget([noCoords, org('a', 10, 10)], [10, 10], 5);
    expect(target.bounds).toBeNull();
  });
});

describe('resolveClusterFlightCamera', () => {
  const target = clusterFlightTarget(
    [org('a', -118.5, 34.0), org('b', -118.2, 34.1)],
    [-118.35, 34.05],
    6,
  );

  it('asks the map to fit the members with padding, capped at the local preset', () => {
    const map = {
      cameraForBounds: vi.fn(() => ({ center: { lng: -118.35, lat: 34.05 }, zoom: 9.2 })),
    };
    const camera = resolveClusterFlightCamera(map, target);
    expect(map.cameraForBounds).toHaveBeenCalledWith(target.bounds, {
      padding: CLUSTER_FLIGHT_PADDING_PX,
      maxZoom: ZOOM_FOR_TIER.local,
    });
    expect(camera).toEqual({ center: [-118.35, 34.05], zoom: 9.2 });
  });

  it('never lands short of the split zoom: a wide-framed cluster still opens', () => {
    const map = { cameraForBounds: vi.fn(() => ({ center: [-118.35, 34.05], zoom: 4.1 })) };
    expect(resolveClusterFlightCamera(map, target).zoom).toBe(6);
  });

  it('falls back to the centroid at the local preset when the members are co-located', () => {
    const map = { cameraForBounds: vi.fn() };
    const pointTarget = clusterFlightTarget([org('a', 1, 1), org('b', 1, 1)], [1, 1], 12);
    expect(resolveClusterFlightCamera(map, pointTarget)).toEqual({
      center: [1, 1],
      zoom: ZOOM_FOR_TIER.local,
    });
    expect(map.cameraForBounds).not.toHaveBeenCalled();
  });

  it('falls back when the map cannot fit the bounds', () => {
    const map = { cameraForBounds: vi.fn(() => undefined) };
    expect(resolveClusterFlightCamera(map, target)).toEqual({
      center: [-118.35, 34.05],
      zoom: ZOOM_FOR_TIER.local,
    });
  });
});
