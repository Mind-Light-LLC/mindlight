import { useEffect, type MutableRefObject, type RefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import { pulseAtmosphereFog } from '../utils/mapboxDarkVectorStyle';

type UseDiscoveryMapSpinLoopParams = {
  mapRef: RefObject<mapboxgl.Map | null>;
  mapUnavailable: boolean;
  spin: boolean;
  spinSpeed: number;
  spinSpeedRef: MutableRefObject<number>;
  targetZoom: number | undefined;
  targetZoomRef: RefObject<number | undefined>;
  isFlyingRef: RefObject<boolean>;
  userInteractingRef: MutableRefObject<boolean>;
  hoverPauseRef: RefObject<boolean>;
};

export function useDiscoveryMapSpinLoop({
  mapRef,
  mapUnavailable,
  spin,
  spinSpeed,
  spinSpeedRef,
  targetZoom,
  targetZoomRef,
  isFlyingRef,
  userInteractingRef,
  hoverPauseRef,
}: UseDiscoveryMapSpinLoopParams): void {
  useEffect(() => {
    if (!spin || mapUnavailable) return undefined;
    const map = mapRef.current;
    if (!map) return undefined;

    const onDown = () => {
      userInteractingRef.current = true;
    };
    const onUp = () => {
      userInteractingRef.current = false;
    };

    map.on('mousedown', onDown);
    map.on('touchstart', onDown);
    map.on('mouseup', onUp);
    map.on('touchend', onUp);
    map.on('dragstart', onDown);
    map.on('dragend', onUp);

    return () => {
      map.off('mousedown', onDown);
      map.off('touchstart', onDown);
      map.off('mouseup', onUp);
      map.off('touchend', onUp);
      map.off('dragstart', onDown);
      map.off('dragend', onUp);
    };
  }, [hoverPauseRef, mapRef, mapUnavailable, spin, userInteractingRef]);

  const driveLoop = targetZoom !== undefined || spin;
  useEffect(() => {
    if (mapUnavailable || !driveLoop) return undefined;

    let rafId = 0;
    let cancelled = false;
    let lastTimestamp = performance.now();

    const tick = (now: number) => {
      if (cancelled) return;
      const dtSeconds = Math.max(0, Math.min(0.1, (now - lastTimestamp) / 1000));
      lastTimestamp = now;
      const m = mapRef.current;
      if (isFlyingRef.current) {
        rafId = requestAnimationFrame(tick);
        return;
      }
      if (m) {
        const target = targetZoomRef.current;
        let nextZoom = m.getZoom();
        let nextLng = m.getCenter().lng;
        let dirty = false;

        if (
          spin &&
          Math.abs(spinSpeedRef.current) > 0.05 &&
          !userInteractingRef.current &&
          !hoverPauseRef.current &&
          (typeof document === 'undefined' || document.visibilityState !== 'hidden')
        ) {
          nextLng += spinSpeedRef.current * dtSeconds;
          dirty = true;
        }

        if (target !== undefined) {
          const diff = target - nextZoom;
          if (Math.abs(diff) > 0.0008) {
            nextZoom = nextZoom + diff * 0.18;
            dirty = true;
          }
        }

        if (dirty) {
          m.jumpTo({ center: [nextLng, m.getCenter().lat], zoom: nextZoom });
        }

        try {
          pulseAtmosphereFog(m, now);
        } catch {
          // style may not be loaded yet
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [
    driveLoop,
    hoverPauseRef,
    isFlyingRef,
    mapRef,
    mapUnavailable,
    spin,
    spinSpeedRef,
    targetZoomRef,
    userInteractingRef,
  ]);

  useEffect(() => {
    spinSpeedRef.current = spinSpeed;
  }, [spinSpeed, spinSpeedRef]);
}
