/**
 * Framer-motion presets for workspace transitions.
 *
 * WHY THIS FILE EXISTS. Before it, the sub-tab fade/rise was copy-pasted into
 * five workspace views with five drifting specs (0.18s/8px, 0.2s/10px,
 * 0.25s/12px), and the workspace-level switch had no motion at all. This file
 * is the single spec both ride on, the same way palette.ts is for color.
 *
 * The numeric durations here are the framer-motion arm of the CSS motion scale
 * in tokens.glass.ts (`motion.fast` = 150ms, `motion.base` = 200ms,
 * `ease-out`). Change the scale in both places or not at all; the test file
 * pins the alignment.
 *
 * Animate opacity and transform only, never blur or layout properties.
 */
import type { Transition } from 'framer-motion';

/** Duration scale in seconds (framer-motion units). */
export const motionDurationSec = {
  /** Micro-interactions and the workspace-level switch (snappier than sub-tabs). */
  fast: 0.15,
  /** Standard surface transitions: sub-tab content swap. */
  base: 0.2,
} as const;

export type MotionSpeed = keyof typeof motionDurationSec;

/** The one easing for surface transitions, matching the CSS scale. */
export const motionEasing = 'easeOut' as const;

/** Vertical travel for the fade-rise pair: enter from +10px, exit to -10px. */
export const riseOffsetPx = 10;

export interface FadeRisePreset {
  initial: { opacity: number; y: number };
  animate: { opacity: number; y: number };
  exit: { opacity: number; y: number };
  transition: Transition;
}

/**
 * The canonical tab-content transition: fade with a slight rise on enter and
 * a mirrored lift on exit.
 *
 * `rise: false` collapses to an opacity-only fade. Two callers need it: the
 * reduced-motion path (an opacity fade is the accepted degradation; it is the
 * transform travel that `prefers-reduced-motion` asks to remove), and
 * full-height surfaces like the team chat that must not bounce their own
 * scroll container.
 */
export function fadeRisePreset(options?: { speed?: MotionSpeed; rise?: boolean }): FadeRisePreset {
  const speed = options?.speed ?? 'base';
  const rise = options?.rise ?? true;
  const y = rise ? riseOffsetPx : 0;
  return {
    initial: { opacity: 0, y },
    animate: { opacity: 1, y: 0 },
    exit: { opacity: 0, y: -y },
    transition: { duration: motionDurationSec[speed], ease: motionEasing },
  };
}

/** Gap between successive card entrances in a staggered group. */
export const staggerDelaySec = 0.035;

/**
 * The fade-rise pair for the nth item of a staggered group (stat tiles, card
 * grids): same spec as fadeRisePreset, entering `index * staggerDelaySec`
 * later. Index-based rather than variant-propagated so it works on children of
 * any container (GlassPanel, plain flex rows) without restructuring the DOM.
 */
export function staggeredFadeRise(
  index: number,
  options?: { speed?: MotionSpeed; rise?: boolean },
): FadeRisePreset {
  const preset = fadeRisePreset(options);
  return {
    ...preset,
    transition: { ...preset.transition, delay: index * staggerDelaySec },
  };
}

/** Shared transition for gliding active-state indicators (layoutId pills). */
export const glideTransition = {
  duration: motionDurationSec.base,
  ease: motionEasing,
} as const;

/** Pressed-state feedback for tappable chrome (tab buttons, pills). */
export const tapPress = { scale: 0.97 } as const;

/**
 * Count-increase pop: a small overshoot spring. Fired ONLY when a count goes
 * up, never on decrease and never on a mere re-render; motion on a data
 * surface must mean an event happened.
 */
export const badgePop: { keyframes: { scale: number[] }; transition: Transition } = {
  keyframes: { scale: [0.6, 1.18, 1] },
  transition: { duration: 0.4, times: [0, 0.65, 1], ease: motionEasing },
};

/** One beam sweep across a surface whose value just changed (realtime glint). */
export const beamSweepSec = 0.7;

/** Accent underline drawing in under a workspace title on entrance. */
export const entranceDrawSec = 0.4;

/** The accent wash that fades off the canvas as a workspace arrives. */
export const accentWashSec = 0.7;
