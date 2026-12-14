import { describe, it, expect } from 'vitest';

import { motion as cssMotionScale } from './tokens.glass';
import {
  badgePop,
  fadeRisePreset,
  motionDurationSec,
  motionEasing,
  riseOffsetPx,
  staggerDelaySec,
  staggeredFadeRise,
} from './motionTokens';

describe('motionTokens', () => {
  it('stays aligned with the CSS motion scale in tokens.glass', () => {
    expect(motionDurationSec.fast * 1000).toBe(parseInt(cssMotionScale.fast, 10));
    expect(motionDurationSec.base * 1000).toBe(parseInt(cssMotionScale.base, 10));
    // 'easeOut' is framer-motion's name for the CSS 'ease-out' curve.
    expect(cssMotionScale.easing).toBe('ease-out');
    expect(motionEasing).toBe('easeOut');
  });

  it('defaults to the base-speed fade-rise pair', () => {
    const preset = fadeRisePreset();
    expect(preset.initial).toEqual({ opacity: 0, y: riseOffsetPx });
    expect(preset.animate).toEqual({ opacity: 1, y: 0 });
    expect(preset.exit).toEqual({ opacity: 0, y: -riseOffsetPx });
    expect(preset.transition).toEqual({ duration: motionDurationSec.base, ease: motionEasing });
  });

  it('collapses to an opacity-only fade when rise is off', () => {
    const preset = fadeRisePreset({ rise: false });
    expect(preset.initial.y).toBe(0);
    expect(preset.exit.y).toBe(-0);
  });

  it('runs the fast duration for the workspace-level switch', () => {
    const preset = fadeRisePreset({ speed: 'fast' });
    expect(preset.transition.duration).toBe(motionDurationSec.fast);
  });

  it('badge pop overshoots and lands back at rest scale', () => {
    const scale = badgePop.keyframes.scale;
    expect(scale[scale.length - 1]).toBe(1);
    expect(Math.max(...scale)).toBeGreaterThan(1);
    expect(badgePop.transition.times.length).toBe(scale.length);
  });

  it('staggers the nth item by n gaps and keeps item zero immediate', () => {
    expect(staggeredFadeRise(0).transition.delay).toBe(0);
    expect(staggeredFadeRise(4).transition.delay).toBeCloseTo(4 * staggerDelaySec);
    // Same movement spec as the base pair; only timing differs.
    expect(staggeredFadeRise(2).initial).toEqual(fadeRisePreset().initial);
  });
});
