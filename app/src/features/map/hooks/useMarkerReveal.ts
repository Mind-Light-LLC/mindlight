/**
 * Drives the `--marker-reveal` custom property on the map container.
 *
 * Two rules share one variable, which is why they share one hook:
 *  - an explicit `markerProgress` from the caller always wins (the hero scroll
 *    animation owns the reveal outright while it is running)
 *  - otherwise the on-load ramp holds pins hidden until the globe's `load` fires,
 *    then eases them in so the globe paints first
 *
 * The value is written straight to the CSS variable rather than through state, so a
 * 1.4s ramp does not re-render the canvas on every animation frame. Extracted from
 * DiscoveryMapCanvas, which had grown past the 300-line function ceiling.
 */
import { useEffect, type RefObject } from 'react';

/** Starting value for the ramp. Negative so the first pins stay fully hidden. */
export const HERO_MARKERS_HIDDEN = -1;
export const HERO_REVEAL_MS = 1400;
export const HERO_REVEAL_DELAY_MS = 150;

export interface MarkerRevealOptions {
  /** Caller-driven progress. When defined it wins outright. */
  markerProgress?: number;
  /** Run the on-load ramp (hero surfaces only). */
  revealMarkersOnLoad?: boolean;
  /** Whether the globe's `load` has fired. */
  mapReady: boolean;
}

export function useMarkerReveal(
  containerRef: RefObject<HTMLDivElement | null>,
  { markerProgress, revealMarkersOnLoad = false, mapReady }: MarkerRevealOptions,
): void {
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    if (markerProgress !== undefined) {
      container.style.setProperty('--marker-reveal', `${markerProgress}`);
      return;
    }
    // When the hero reveal animation owns --marker-reveal, leave it in place.
    if (!revealMarkersOnLoad) {
      container.style.removeProperty('--marker-reveal');
    }
  }, [containerRef, markerProgress, revealMarkersOnLoad]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !revealMarkersOnLoad) return undefined;
    const reduceMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) {
      container.style.setProperty('--marker-reveal', '1');
      return undefined;
    }
    if (!mapReady) {
      container.style.setProperty('--marker-reveal', `${HERO_MARKERS_HIDDEN}`);
      return undefined;
    }
    let raf = 0;
    const start = performance.now() + HERO_REVEAL_DELAY_MS;
    const tick = (now: number) => {
      const t = Math.min(1, Math.max(0, (now - start) / HERO_REVEAL_MS));
      const eased = 1 - Math.pow(1 - t, 3);
      container.style.setProperty(
        '--marker-reveal',
        `${HERO_MARKERS_HIDDEN + (1 - HERO_MARKERS_HIDDEN) * eased}`,
      );
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [containerRef, revealMarkersOnLoad, mapReady]);
}
