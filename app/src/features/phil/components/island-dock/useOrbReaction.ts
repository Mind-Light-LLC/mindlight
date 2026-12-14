import { useCallback, useRef, useState } from 'react';

/**
 * Phil's orb reacts when you hover the capsule: one of six moves, chosen at
 * random, never the same one twice running.
 *
 * The "never twice running" rule is the whole point. A single canned animation
 * on hover reads as a CSS transition, which is to say as nothing; six that can
 * repeat still land on the same one often enough to feel mechanical. Excluding
 * the previous pick costs one comparison and is what makes the orb read as
 * something that noticed you rather than a control with a hover state.
 *
 * Reactions never overlap. A second hover while one is running is ignored
 * rather than queued, because restarting mid-animation snaps the transform and
 * looks broken, and a queue would let a few seconds of hovering buy a long tail
 * of animation the person is no longer watching.
 *
 * Clearing is done on a timer rather than by listening for `animationend`,
 * deliberately. The event does not fire in two cases this component hits
 * routinely: the capsule is hidden the moment the sheet opens, which is one
 * click after the hover that started the reaction, and under reduced motion the
 * animation is zeroed so there is nothing to end. A listener would therefore
 * need this same timer as a fallback anyway, and `running` latching true would
 * silently kill every later reaction for the rest of the session.
 */
export const ORB_REACTIONS = [
  'orbBloom',
  'orbBounce',
  'orbWobble',
  'orbNod',
  'orbSpin',
  'orbShimmer',
] as const;

export type OrbReaction = (typeof ORB_REACTIONS)[number];

/** Longest reaction is 1100ms; the fallback clears comfortably after it. */
const REACTION_FALLBACK_MS = 1400;

export interface UseOrbReactionResult {
  /** CSS-module class key to append to the orb, or '' when nothing is running. */
  reaction: OrbReaction | '';
  /** Call on hover or focus of the capsule. */
  react: () => void;
}

export function useOrbReaction(): UseOrbReactionResult {
  const [reaction, setReaction] = useState<OrbReaction | ''>('');
  const previous = useRef<OrbReaction | null>(null);
  const running = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const react = useCallback(() => {
    if (running.current) return;

    const pool = ORB_REACTIONS.filter((move) => move !== previous.current);
    const pick = pool[Math.floor(Math.random() * pool.length)];

    previous.current = pick;
    running.current = true;
    setReaction(pick);

    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      running.current = false;
      setReaction('');
    }, REACTION_FALLBACK_MS);
  }, []);

  return { reaction, react };
}
