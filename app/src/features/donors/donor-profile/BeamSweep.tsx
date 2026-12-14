import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE_BEAM } from '../motion';
import { DONORS_ACCENT } from '../donorsAccent';

/**
 * Decorative one-shot rose "light sweep" overlay. Translates a soft gradient
 * bar across its parent once on mount, then rests hidden. Purely decorative
 * (pointer-events: none). Renders nothing when the user prefers reduced motion.
 *
 * The parent must be position:relative and overflow:hidden.
 */
const BeamSweep = () => {
  const reduced = useReducedMotion();
  if (reduced) return null;

  return (
    <motion.div
      aria-hidden="true"
      initial={{ x: '-130%', skewX: -15 }}
      animate={{ x: '130%', skewX: -15 }}
      transition={{ duration: 0.7, ease: EASE_BEAM }}
      style={{
        position: 'absolute',
        top: 0,
        bottom: 0,
        left: 0,
        width: '55%',
        pointerEvents: 'none',
        background: `linear-gradient(90deg, transparent, ${DONORS_ACCENT}14, transparent)`,
      }}
    />
  );
};

export default BeamSweep;
