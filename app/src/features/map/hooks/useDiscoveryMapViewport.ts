import { useEffect, useState, type RefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { DiscoveryDensityTier } from '../types';
import { densityTierFromMapZoom } from '../utils/discoveryMapManifest';
import { attachMapLayoutRefresh } from '../utils/mapPanRefresh';

type UseDiscoveryMapViewportParams = {
  mapRef: RefObject<mapboxgl.Map | null>;
  mapReady: boolean;
  densityTier: DiscoveryDensityTier;
  isFlyingRef: RefObject<boolean>;
  onDensityTierFromZoom?: (tier: DiscoveryDensityTier) => void;
};

export function useDiscoveryMapViewport({
  mapRef,
  mapReady,
  densityTier,
  isFlyingRef,
  onDensityTierFromZoom,
}: UseDiscoveryMapViewportParams): { viewportVersion: number; mapZoom: number | undefined } {
  const [viewportVersion, setViewportVersion] = useState(0);
  const [mapZoom, setMapZoom] = useState<number | undefined>(undefined);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return undefined;

    const refreshViewport = () => {
      setViewportVersion((v) => v + 1);
      setMapZoom(map.getZoom());
    };

    const onZoomEnd = () => {
      refreshViewport();
      if (isFlyingRef.current || !onDensityTierFromZoom) return;
      const suggested = densityTierFromMapZoom(map.getZoom());
      if (suggested !== densityTier) {
        onDensityTierFromZoom(suggested);
      }
    };

    setMapZoom(map.getZoom());
    refreshViewport();
    const detachLayout = attachMapLayoutRefresh(map, refreshViewport);
    map.on('zoomend', onZoomEnd);

    return () => {
      detachLayout();
      map.off('zoomend', onZoomEnd);
    };
  }, [densityTier, isFlyingRef, mapReady, mapRef, onDensityTierFromZoom]);

  return { viewportVersion, mapZoom };
}
