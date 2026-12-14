/**
 * Mounts the World Lens fill on the live map and keeps it in step with the
 * input. The Mapbox work (`utils/worldLensLayerOps.ts`) loads on demand when
 * the canvas is first ready. Returns the shown countries with no reading.
 */
import { useEffect, useRef, useState } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { WorldLensClickedPlace, WorldLensLayerInput } from '../utils/worldLensLayerOps';

export type { WorldLensClickedPlace, WorldLensLayerInput } from '../utils/worldLensLayerOps';

type Ops = typeof import('../utils/worldLensLayerOps');

/* eslint-disable no-restricted-syntax -- loaded on first map readiness to keep discovery-public under its bundle baseline */
const loadOps = (): Promise<Ops> => import('../utils/worldLensLayerOps');
/* eslint-enable no-restricted-syntax */

export function useWorldLensLayer(
  mapRef: React.RefObject<mapboxgl.Map | null>,
  mapReady: boolean,
  input: WorldLensLayerInput,
  onPlaceClick?: (place: WorldLensClickedPlace) => void,
): number | null {
  const [noDataCount, setNoDataCount] = useState<number | null>(null);
  const opsRef = useRef<Ops | null>(null);
  const inputRef = useRef(input);
  inputRef.current = input;
  const clickRef = useRef(onPlaceClick);
  clickRef.current = onPlaceClick;

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return undefined;
    let alive = true;
    let unbind: (() => void) | null = null;
    const mount = () => {
      const ops = opsRef.current;
      if (!ops || !alive) return;
      try {
        ops.attachLayers(map);
        ops.applyInput(map, inputRef.current);
        unbind?.();
        unbind = ops.bindPlaceClick(map, (place) => clickRef.current?.(place));
      } catch (error) {
        console.warn('[WorldLens] layer attach failed', error);
      }
    };
    void loadOps().then((ops) => {
      if (!alive) return;
      opsRef.current = ops;
      if (map.isStyleLoaded()) mount();
      else map.once('idle', mount);
      // A style reload drops every added source; put the lens back on top of it.
      map.on('style.load', mount);
    });
    return () => {
      alive = false;
      unbind?.();
      map.off('style.load', mount);
      map.off('idle', mount);
      opsRef.current?.detachLayers(map);
    };
  }, [mapRef, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    const ops = opsRef.current;
    if (!map || !mapReady || !ops) return undefined;
    try {
      ops.applyInput(map, input);
    } catch (error) {
      console.warn('[WorldLens] layer update failed', error);
    }
    if (!input.shaded || !input.option) {
      setNoDataCount(null);
      return undefined;
    }
    const recount = () => {
      const next = ops.countNoData(map, input.readings);
      setNoDataCount((prev) => (prev === next ? prev : next));
    };
    recount();
    map.on('idle', recount);
    return () => {
      map.off('idle', recount);
    };
  }, [mapRef, mapReady, input]);

  return noDataCount;
}
