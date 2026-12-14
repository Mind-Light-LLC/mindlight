import { useCallback, useEffect, useRef, useState } from 'react';

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Milliseconds between typed chunks. Exported so tests can advance fake timers. */
export const TYPE_STEP_MS = 36;

/**
 * Reveals `text` a few characters at a time, the way Phil's drafts arrive on
 * screen. Reduced motion shows the whole text at once. `replay` starts over.
 */
export function useTypewriter(text: string, chunk = 3) {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? text.length : 0));
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (timer.current) clearInterval(timer.current);
    timer.current = null;
  }, []);

  const start = useCallback(() => {
    stop();
    if (prefersReducedMotion()) {
      setShown(text.length);
      return;
    }
    setShown(0);
    timer.current = setInterval(() => {
      setShown((n) => {
        if (n + chunk >= text.length) {
          stop();
          return text.length;
        }
        return n + chunk;
      });
    }, TYPE_STEP_MS);
  }, [chunk, stop, text.length]);

  useEffect(() => {
    start();
    return stop;
  }, [start, stop]);

  return { typed: text.slice(0, shown), done: shown >= text.length, replay: start };
}
