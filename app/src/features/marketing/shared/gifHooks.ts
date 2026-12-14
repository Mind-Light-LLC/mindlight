import { useEffect, useRef, useState } from 'react';

/** Honor the visitor's reduced-motion preference so the looping demos hold still. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

export interface AutoplaySequence {
  /** Active step index. */
  step: number;
  /** Total steps in the loop. */
  total: number;
  /** True when the visitor prefers reduced motion (sequence is frozen). */
  reduced: boolean;
  /** Restart the loop from the first step. */
  replay: () => void;
}

/**
 * Drives a looping, auto-advancing step machine (the "GIF"). Each entry in
 * `durations` is how long that step holds before advancing; after the final
 * step it loops back to the top. When the visitor prefers reduced motion it
 * jumps straight to the final, fully composed frame and stops.
 *
 * `durations` MUST be a stable reference (a module constant), not an inline
 * array, or the loop restarts on every render.
 */
export function useAutoplaySequence(durations: number[]): AutoplaySequence {
  const reduced = usePrefersReducedMotion();
  const total = durations.length;
  const [step, setStep] = useState(0);
  const [nonce, setNonce] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (reduced) {
      setStep(total - 1);
      return undefined;
    }
    setStep(0);
    let current = 0;
    const tick = () => {
      timer.current = setTimeout(() => {
        current = (current + 1) % total;
        setStep(current);
        tick();
      }, durations[current]);
    };
    tick();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // durations is required to be stable; excluding it keeps the loop from resetting.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduced, total, nonce]);

  return { step, total, reduced, replay: () => setNonce((n) => n + 1) };
}
