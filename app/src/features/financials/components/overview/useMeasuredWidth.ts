import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The rendered width of an element, kept current through a ResizeObserver.
 *
 * Exists so the money flow can be drawn in real pixels at a FIXED height. An
 * SVG scaled through its viewBox scales its text too: at 2000px the figure was
 * 700px tall with 20px column heads, at 1024px the labels were 8px. Reading
 * the width and laying out at 1:1 keeps every label at its CSS size and lets
 * the ribbons, which have no natural length, take whatever room there is.
 *
 * A callback ref rather than a layout effect, because the element it measures
 * is mounted conditionally (the figure renders only in the ready state, after
 * the empty and not-connected states). An effect with empty deps would run
 * once against a null ref and never observe the element that arrives later.
 * The callback runs at commit, before paint, so the first frame is already
 * drawn at the real width.
 *
 * `fallback` is what jsdom and SSR see: neither has a ResizeObserver, and
 * `getBoundingClientRect` reads 0 there, which is never a width to draw at.
 */
export function useMeasuredWidth(fallback: number): {
  ref: (el: HTMLElement | null) => void;
  width: number;
} {
  const [width, setWidth] = useState(fallback);
  const observer = useRef<ResizeObserver | null>(null);

  const ref = useCallback((el: HTMLElement | null) => {
    observer.current?.disconnect();
    observer.current = null;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const read = () => {
      const next = Math.round(el.getBoundingClientRect().width);
      if (next > 0) setWidth((prev) => (prev === next ? prev : next));
    };
    read();
    const next = new ResizeObserver(read);
    next.observe(el);
    observer.current = next;
  }, []);

  useEffect(() => () => observer.current?.disconnect(), []);

  return { ref, width };
}
