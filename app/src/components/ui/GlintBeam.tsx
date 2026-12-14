import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';

import { beamSweepSec, motionEasing } from '@styles/motionTokens';

/**
 * Realtime glint: fire once each time `watch` changes AFTER first mount.
 *
 * The watched value changing IS the event signal: realtime invalidation
 * upstream re-derives the value, so a change here means a record actually
 * landed. Nothing fires on mount (the initial value is not news) and nothing
 * loops; each change plays one sweep.
 */
export function useGlintOnChange(watch: unknown): {
  beamKey: number;
  active: boolean;
  done: () => void;
} {
  const [beamKey, setBeamKey] = useState(0);
  const [active, setActive] = useState(false);
  const previous = useRef(watch);
  const mounted = useRef(false);

  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      previous.current = watch;
      return;
    }
    if (watch !== previous.current) {
      previous.current = watch;
      setBeamKey((k) => k + 1);
      setActive(true);
    }
  }, [watch]);

  const done = useCallback(() => setActive(false), []);
  return { beamKey, active, done };
}

export interface GlintBeamProps {
  /** Bump to replay while active (from useGlintOnChange). */
  beamKey: number;
  /** Unmount callback once the sweep finishes. */
  onDone?: () => void;
  /** Workspace accent hex; brand gold by default. */
  accent?: string;
}

/**
 * The sweep itself: one diagonal accent beam crossing the host surface.
 * The HOST must be `position: relative` with `overflow: hidden`, or the beam
 * paints outside the tile. Opacity/transform only, per the glass kit rule.
 */
export function GlintBeam({ beamKey, onDone, accent = '#D4AF37' }: GlintBeamProps) {
  return (
    <motion.div
      key={beamKey}
      data-testid="glint-beam"
      aria-hidden
      initial={{ x: '-130%' }}
      animate={{ x: '130%' }}
      transition={{ duration: beamSweepSec, ease: motionEasing }}
      onAnimationComplete={onDone}
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background: `linear-gradient(105deg, transparent 38%, color-mix(in srgb, ${accent} 28%, transparent) 50%, transparent 62%)`,
      }}
    />
  );
}
