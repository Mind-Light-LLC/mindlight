import React, { type ReactNode } from 'react';
import { motion } from 'framer-motion';

import { light, gold, motionTokens } from '../../brandKitTheme';

export interface MotionDef {
  id: string;
  label: string;
  blurb: string;
  code: string;
  /** Render the demo. `k` remounts the element to replay; honor `reduce`. */
  render: (k: string, reduce: boolean) => ReactNode;
}

const E = motionTokens.ease;
const chip = (extra: React.CSSProperties = {}): React.CSSProperties => ({
  background: gold.gradient,
  borderRadius: '8px',
  ...extra,
});

export const MOTION_DEFS: MotionDef[] = [
  {
    id: 'fade-up',
    label: 'Reveal',
    blurb: 'Content rises into place as it enters the viewport.',
    code: 'opacity 0→1, y 24→0',
    render: (k, reduce) => (
      <motion.div
        key={k}
        initial={reduce ? false : { opacity: 0, y: 24 }}
        animate={reduce ? { opacity: 1, y: 0 } : { opacity: [0, 1, 1, 0], y: [24, 0, 0, 24] }}
        transition={
          reduce
            ? { duration: 0 }
            : { duration: 2.8, times: [0, 0.25, 0.75, 1], repeat: Infinity, ease: E }
        }
        style={chip({ width: '72%', height: '38px' })}
      />
    ),
  },
  {
    id: 'stagger',
    label: 'Stagger',
    blurb: 'Lists arrive one beat after another, never all at once.',
    code: 'staggerChildren 0.12s',
    render: (k, reduce) => (
      <div key={k} style={{ display: 'flex', gap: '8px', alignItems: 'flex-end', height: '54px' }}>
        {[28, 44, 36, 52].map((h, i) => (
          <motion.span
            key={i}
            initial={reduce ? false : { opacity: 0, scaleY: 0.2 }}
            animate={
              reduce
                ? { opacity: 1, scaleY: 1 }
                : { opacity: [0, 1, 1, 0], scaleY: [0.2, 1, 1, 0.2] }
            }
            transition={
              reduce
                ? { duration: 0 }
                : {
                    duration: 2.6,
                    times: [0, 0.2, 0.8, 1],
                    repeat: Infinity,
                    delay: i * 0.12,
                    ease: E,
                  }
            }
            style={chip({ width: '18px', height: `${h}px`, transformOrigin: 'bottom' })}
          />
        ))}
      </div>
    ),
  },
  {
    id: 'spring',
    label: 'Spring pop',
    blurb: 'Interactive elements snap in with a little life.',
    code: 'spring(220, 18)',
    render: (k, reduce) => (
      <motion.div
        key={k}
        initial={reduce ? false : { scale: 0.4, rotate: -20 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={
          reduce
            ? { duration: 0 }
            : { ...motionTokens.spring, repeat: Infinity, repeatType: 'reverse', repeatDelay: 0.7 }
        }
        style={chip({ width: '54px', height: '54px', borderRadius: '50%' })}
      />
    ),
  },
  {
    id: 'shimmer',
    label: 'Gold shimmer',
    blurb: 'A slow sweep marks loading and live state.',
    code: 'gradient sweep, loop',
    render: (k, reduce) => (
      <div
        style={{
          position: 'relative',
          width: '80%',
          height: '38px',
          borderRadius: '8px',
          background: light.lineSoft,
          overflow: 'hidden',
        }}
      >
        {!reduce && (
          <motion.span
            key={k}
            initial={{ x: '-120%' }}
            animate={{ x: '220%' }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{
              position: 'absolute',
              inset: 0,
              width: '60%',
              background:
                'linear-gradient(100deg, transparent, rgba(212,175,55,0.65), transparent)',
            }}
          />
        )}
      </div>
    ),
  },
  {
    id: 'grow',
    label: 'Progress',
    blurb: 'Values and bars grow from the leading edge.',
    code: 'scaleX 0→1, origin left',
    render: (k, reduce) => (
      <motion.div
        key={k}
        initial={reduce ? false : { scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={
          reduce
            ? { duration: 0 }
            : { duration: 0.9, ease: E, repeat: Infinity, repeatType: 'reverse', repeatDelay: 0.5 }
        }
        style={chip({ width: '80%', height: '20px', transformOrigin: 'left' })}
      />
    ),
  },
  {
    id: 'lift',
    label: 'Hover lift',
    blurb: 'Surfaces float on a gentle loop, and rise toward the cursor on hover.',
    code: 'y bob, lift on hover',
    render: (k, reduce) => (
      <motion.div
        key={k}
        initial={reduce ? false : { y: 0 }}
        animate={reduce ? { y: 0 } : { y: [0, -9, 0] }}
        transition={
          reduce ? { duration: 0 } : { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
        }
        whileHover={reduce ? undefined : { y: -14, boxShadow: '0 20px 44px rgba(184,134,11,0.34)' }}
        style={chip({
          width: '60%',
          height: '48px',
          background: light.panel,
          border: `1px solid ${gold.edge}`,
          cursor: 'pointer',
        })}
      />
    ),
  },
];
