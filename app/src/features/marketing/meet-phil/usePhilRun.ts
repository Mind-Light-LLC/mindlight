import { useCallback, useEffect, useRef, useState } from 'react';

import { PHIL_AREAS, PHIL_STEP_MS, totalSteps, type PhilAreaId } from './playgroundData';

export interface PhilRunState {
  area: PhilAreaId;
  q: number;
  step: number;
  approved: boolean;
  editing: boolean;
}

const prefersReducedMotion = (): boolean =>
  typeof window !== 'undefined' &&
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

const fresh = (area: PhilAreaId, q: number, step: number): PhilRunState => ({
  area,
  q,
  step,
  approved: false,
  editing: false,
});

export const findArea = (id: PhilAreaId) => PHIL_AREAS.find((a) => a.id === id) ?? PHIL_AREAS[0];

/** Each pick restarts a run: one tool per step, then the answer, then the card.
 * Timers clear on re-pick and unmount; reduced motion lands on the end state. */
export function usePhilRun(initial: PhilAreaId) {
  const [state, setState] = useState<PhilRunState>(fresh(initial, 0, 0));
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearTimers = useCallback(() => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  }, []);

  const run = useCallback(
    (area: PhilAreaId, q: number) => {
      clearTimers();
      const total = totalSteps(findArea(area).qs[q] ?? findArea(area).qs[0]);
      const instant = prefersReducedMotion();
      setState(fresh(area, q, instant ? total : 0));
      if (instant) return;
      for (let n = 1; n <= total; n += 1) {
        const tick = () => setState((prev) => ({ ...prev, step: n }));
        timers.current.push(setTimeout(tick, n * PHIL_STEP_MS));
      }
    },
    [clearTimers],
  );

  useEffect(() => {
    run(initial, 0);
    return clearTimers;
  }, [run, clearTimers, initial]);

  return {
    state,
    pickArea: (area: PhilAreaId) => run(area, 0),
    pickQuestion: (q: number) => run(state.area, q),
    approve: () => setState((prev) => ({ ...prev, approved: true, editing: false })),
    edit: () => setState((prev) => ({ ...prev, editing: true })),
  };
}
