import { useEffect } from 'react';
import type { RefObject } from 'react';
import type mapboxgl from 'mapbox-gl';
import type { DiscoveryDensityTier } from '../types';
import { GLOBAL_TIER_STABLE_ZOOM_MAX } from '../utils/discoveryMapManifest';
import { globeHorizonVisibilityFactor } from '../utils/discoveryGlobeMath';

interface UseMarkerViewportFadeOptions {
  /** Mapbox map instance, available once map.on('load') has fired. */
  mapRef: RefObject<mapboxgl.Map | null>;
  /** Container element used to measure viewport dimensions. */
  containerRef: RefObject<HTMLDivElement | null>;
  /** Map of nonprofit id → marker DOM element. */
  markerElementsRef: RefObject<Map<string, HTMLButtonElement>>;
  /** Map of nonprofit id → [lng, lat]. The projection key for screen-space math. */
  markerCoordsRef: RefObject<Map<string, [number, number]>>;
  /** True once the underlying map has loaded; gates listener attachment. */
  mapReady: boolean;
  densityTier?: DiscoveryDensityTier;
}

/*
 * Per-marker viewport tracker.
 *
 * Markers that drift behind the floating search bar (top of the viewport)
 * gradually fade to 0; markers that drift past the viewport edges fade out
 * entirely. Both transitions key off the shared `--marker-visibility` CSS
 * custom property on the inner `.marker` button — opacity-only on interactive
 * maps so Mapbox's positioned host is never scaled. The tracker re-projects every
 * marker on each map render so panning, zooming, flyTo, and the ambient
 * spin all contribute to the same animation.
 */
export function useMarkerViewportFade({
  mapRef,
  containerRef,
  markerElementsRef,
  markerCoordsRef,
  mapReady,
  densityTier = 'global',
}: UseMarkerViewportFadeOptions): void {
  useEffect(() => {
    if (!mapReady) return undefined;
    const map = mapRef.current;
    if (!map) return undefined;

    // The floating search pill sits ~4.2rem from the top with ~3.6rem of
    // height + chip row. We exclude markers within that band by treating
    // points with screen-y below the cutoff as "behind the chrome." The
    // fade window above the cutoff softens the edge so markers don't pop
    // in and out instantly at the boundary.
    const TOP_EXCLUSION_PX = 150;
    const TOP_FADE_PX = 70;
    const EDGE_PADDING_PX = 36;

    // The fade is visual-only — Mapbox repositions the marker host at full frame
    // rate regardless of this hook. Throttle the recompute to ~33fps and skip DOM
    // writes whose value barely changed. That removes the per-frame style thrash
    // (~100 markers × 60fps style writes during the ambient spin) that made the
    // hero globe janky. State is keyed by element identity (WeakMap) so a
    // re-mounted marker always gets a fresh write.
    const MIN_INTERVAL_MS = 30;
    const VISIBILITY_EPSILON = 0.02;
    const lastState = new WeakMap<HTMLButtonElement, { v: number; h: boolean }>();

    let rafId = 0;
    let lastComputeTs = 0;

    const computeVisibility = () => {
      rafId = 0;
      const nowTs = performance.now();
      if (nowTs - lastComputeTs < MIN_INTERVAL_MS) return;
      lastComputeTs = nowTs;
      const container = containerRef.current;
      if (!container) return;

      const width = container.clientWidth;
      const height = container.clientHeight;
      const markerElements = markerElementsRef.current;
      const markerCoords = markerCoordsRef.current;
      if (!markerElements || !markerCoords) return;

      const isPassiveHero =
        container.dataset.presentation === 'hero' || container.dataset.gesturesEnabled === 'false';
      const skipEdgeFade =
        isPassiveHero || (densityTier === 'global' && map.getZoom() <= GLOBAL_TIER_STABLE_ZOOM_MAX);

      const center = map.getCenter();
      const cameraCenter = { lat: center.lat, lng: center.lng };
      const useGlobeOcclusion = map.getProjection()?.name === 'globe' || map.getZoom() < 6;

      markerElements.forEach((el, id) => {
        const coords = markerCoords.get(id);
        if (!coords) return;

        const point = map.project(coords);
        const x = point.x;
        const y = point.y;

        let visibility = 1;

        if (!isPassiveHero) {
          if (y < TOP_EXCLUSION_PX) {
            visibility = 0;
          } else if (y < TOP_EXCLUSION_PX + TOP_FADE_PX) {
            visibility = (y - TOP_EXCLUSION_PX) / TOP_FADE_PX;
          }
        }

        if (!skipEdgeFade) {
          if (x < -EDGE_PADDING_PX || x > width + EDGE_PADDING_PX) {
            visibility = 0;
          } else if (x < EDGE_PADDING_PX) {
            visibility = Math.min(visibility, (x + EDGE_PADDING_PX) / (EDGE_PADDING_PX * 2));
          } else if (x > width - EDGE_PADDING_PX) {
            visibility = Math.min(
              visibility,
              (width + EDGE_PADDING_PX - x) / (EDGE_PADDING_PX * 2),
            );
          }
          if (y > height + EDGE_PADDING_PX) {
            visibility = 0;
          } else if (y > height - EDGE_PADDING_PX) {
            visibility = Math.min(
              visibility,
              (height + EDGE_PADDING_PX - y) / (EDGE_PADDING_PX * 2),
            );
          }
        }

        if (useGlobeOcclusion) {
          const horizon = globeHorizonVisibilityFactor(cameraCenter, {
            lat: coords[1],
            lng: coords[0],
          });
          visibility *= horizon;
        }

        const next = Math.max(0, Math.min(1, visibility));
        const hiddenNow = next <= 0.05;
        // Skip the DOM write when neither the hidden state nor the visibility
        // (beyond a small epsilon) has changed since this element was last written.
        const prev = lastState.get(el);
        if (prev && prev.h === hiddenNow && Math.abs(prev.v - next) < VISIBILITY_EPSILON) {
          return;
        }
        el.style.setProperty('--marker-visibility', `${next}`);
        if (hiddenNow) {
          el.setAttribute('data-marker-hidden', '1');
        } else {
          el.removeAttribute('data-marker-hidden');
        }
        lastState.set(el, { v: next, h: hiddenNow });
      });
    };

    const schedule = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(computeVisibility);
    };

    map.on('move', schedule);
    map.on('moveend', schedule);
    // `render` covers the ambient spin + interpolated zoom RAF loop above,
    // which mutates the camera without firing 'move' events on every frame.
    map.on('render', schedule);
    map.on('resize', schedule);

    schedule();

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      map.off('move', schedule);
      map.off('moveend', schedule);
      map.off('render', schedule);
      map.off('resize', schedule);
    };
  }, [densityTier, mapReady, mapRef, containerRef, markerElementsRef, markerCoordsRef]);
}
