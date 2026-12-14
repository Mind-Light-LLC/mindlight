import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MutableRefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import { useDiscoveryClusterMarkers } from './useDiscoveryClusterMarkers';
import type { DiscoveryClusterMarker } from '../utils/discoveryClusterLayout';
import type { DiscoveryNonprofit } from '../types';
import { CLUSTER_FLIGHT_DURATION_MS, CLUSTER_FLIGHT_PADDING_PX } from '../utils/clusterFlight';
import { ZOOM_FOR_TIER } from '../utils/discoveryMapManifest';

vi.mock('mapbox-gl', () => {
  class MockMarker {
    element: HTMLElement;
    constructor(opts: { element: HTMLElement }) {
      this.element = opts.element;
    }
    setLngLat() {
      return this;
    }
    addTo() {
      document.body.appendChild(this.element);
      return this;
    }
    remove() {
      this.element.remove();
    }
  }
  return { default: { Marker: MockMarker } };
});

function makeCluster(id: number, count: number, expansionZoom = 9): DiscoveryClusterMarker {
  return {
    id: `cluster:${id}`,
    clusterId: id,
    count,
    dominant: { id: `np-${id}`, name: `Org ${id}`, category: 'Environment' } as DiscoveryNonprofit,
    mixedCategory: false,
    categoryShares: [{ category: 'Environment', share: 1 }],
    expansionZoom,
    flight: {
      bounds: [
        [-118.6, 33.9],
        [-118.3, 34.1],
      ],
      center: [-118.49, 34.01],
      minZoom: expansionZoom,
      maxZoom: ZOOM_FOR_TIER.local,
    },
    display: { lng: -118.49, lat: 34.01, offsetPx: { x: 0, y: 0 }, offset: false },
  };
}

function makeHarness() {
  const map = {
    flyTo: vi.fn(),
    once: vi.fn(),
    getZoom: vi.fn(() => 9.4),
    cameraForBounds: vi.fn(() => ({ center: { lng: -118.45, lat: 34.0 }, zoom: 9.4 })),
  };
  return {
    map,
    mapRef: { current: map as unknown as mapboxgl.Map },
    hoverPauseRef: { current: false },
    markerElementsRef: { current: new Map<string, HTMLButtonElement>() },
    markerCoordsRef: { current: new Map<string, [number, number]>() },
    isFlyingRef: { current: false },
    targetZoomRef: { current: undefined } as MutableRefObject<number | undefined>,
  };
}

describe('useDiscoveryClusterMarkers', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('mounts a coin per cluster with the +N badge and registers shared refs', () => {
    const h = makeHarness();
    renderHook(() =>
      useDiscoveryClusterMarkers({ ...h, clusters: [makeCluster(7, 4)], gesturesEnabled: true }),
    );

    const coin = document.querySelector<HTMLButtonElement>('button[data-cluster-count]');
    expect(coin).not.toBeNull();
    expect(coin?.dataset.clusterCount).toBe('4');
    expect(coin?.getAttribute('aria-label')).toBe('Zoom into 4 nonprofits');
    // "+N" badge counts the members beyond the displayed face.
    expect(coin?.textContent).toContain('+3');
    expect(h.markerElementsRef.current.get('cluster:7')).toBe(coin);
    expect(h.markerCoordsRef.current.get('cluster:7')).toEqual([-118.49, 34.01]);
  });

  it('tap flies into the members area, framed against the live viewport, riding the camera-loop rails', () => {
    const h = makeHarness();
    const onFlightEnd = vi.fn();
    const cluster = makeCluster(3, 5, 7);
    renderHook(() =>
      useDiscoveryClusterMarkers({
        ...h,
        clusters: [cluster],
        gesturesEnabled: true,
        onFlightEnd,
      }),
    );

    document.querySelector<HTMLButtonElement>('button[data-cluster-count]')?.click();

    // The landing frames every member (bounds + padding), not one expansion step.
    expect(h.map.cameraForBounds).toHaveBeenCalledWith(cluster.flight.bounds, {
      padding: CLUSTER_FLIGHT_PADDING_PX,
      maxZoom: ZOOM_FOR_TIER.local,
    });
    expect(h.map.flyTo).toHaveBeenCalledWith({
      center: [-118.45, 34.0],
      zoom: 9.4,
      duration: CLUSTER_FLIGHT_DURATION_MS,
      essential: true,
    });
    // The rAF camera loop must pause for the flight and adopt the new zoom target,
    // or it would jumpTo straight back to the dial zoom and cancel the flight.
    expect(h.isFlyingRef.current).toBe(true);
    expect(h.targetZoomRef.current).toBe(9.4);
    expect(h.map.once).toHaveBeenCalledWith('moveend', expect.any(Function));

    // moveend releases the flight flag and hands the landing back for the dial resync.
    const onMoveEnd = h.map.once.mock.calls[0][1] as () => void;
    onMoveEnd();
    expect(h.isFlyingRef.current).toBe(false);
    expect(onFlightEnd).toHaveBeenCalledWith(h.map);
  });

  it('never lands short of the split zoom, so the tapped coin is gone on arrival', () => {
    const h = makeHarness();
    h.map.cameraForBounds.mockReturnValue({ center: { lng: -118.45, lat: 34.0 }, zoom: 3.2 });
    renderHook(() =>
      useDiscoveryClusterMarkers({ ...h, clusters: [makeCluster(4, 3, 8)], gesturesEnabled: true }),
    );
    document.querySelector<HTMLButtonElement>('button[data-cluster-count]')?.click();
    expect(h.map.flyTo).toHaveBeenCalledWith(expect.objectContaining({ zoom: 8 }));
  });

  it('attaches no zoom tap on passive canvases (gestures disabled)', () => {
    const h = makeHarness();
    renderHook(() =>
      useDiscoveryClusterMarkers({ ...h, clusters: [makeCluster(1, 2)], gesturesEnabled: false }),
    );

    document.querySelector<HTMLButtonElement>('button[data-cluster-count]')?.click();
    expect(h.map.flyTo).not.toHaveBeenCalled();
  });

  it('removes coins that merged away and cleans the shared refs', () => {
    const h = makeHarness();
    const { rerender } = renderHook(
      ({ clusters }: { clusters: DiscoveryClusterMarker[] }) =>
        useDiscoveryClusterMarkers({ ...h, clusters, gesturesEnabled: true }),
      { initialProps: { clusters: [makeCluster(1, 3), makeCluster(2, 2)] } },
    );
    expect(document.querySelectorAll('button[data-cluster-count]').length).toBe(2);

    rerender({ clusters: [makeCluster(1, 3)] });
    expect(document.querySelectorAll('button[data-cluster-count]').length).toBe(1);
    expect(h.markerElementsRef.current.has('cluster:2')).toBe(false);
    expect(h.markerCoordsRef.current.has('cluster:2')).toBe(false);
    expect(h.markerElementsRef.current.has('cluster:1')).toBe(true);
  });
});
