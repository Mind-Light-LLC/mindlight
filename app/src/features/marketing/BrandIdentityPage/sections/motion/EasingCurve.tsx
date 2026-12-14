import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import { light, gold, motionTokens, fonts } from '../../brandKitTheme';

// Signature ease: cubic-bezier(0.25, 0.46, 0.45, 0.94), endpoints (0,0)->(1,1).
const [X1, Y1, X2, Y2] = motionTokens.ease;
const bx = (s: number) => 3 * X1 * (1 - s) ** 2 * s + 3 * X2 * (1 - s) * s ** 2 + s ** 3;
const by = (s: number) => 3 * Y1 * (1 - s) ** 2 * s + 3 * Y2 * (1 - s) * s ** 2 + s ** 3;

const PAD = 28;
const SIZE = 184;
const SAMPLES = 24;
const toX = (s: number) => PAD + bx(s) * SIZE;
const toY = (s: number) => PAD + (1 - by(s)) * SIZE;

const PATH = Array.from({ length: SAMPLES + 1 }, (_, i) => {
  const s = i / SAMPLES;
  return `${i === 0 ? 'M' : 'L'} ${toX(s).toFixed(1)} ${toY(s).toFixed(1)}`;
}).join(' ');

const CXS = Array.from({ length: SAMPLES + 1 }, (_, i) => toX(i / SAMPLES));
const CYS = Array.from({ length: SAMPLES + 1 }, (_, i) => toY(i / SAMPLES));

const LOOP = 2.6;

// ── The signature ease, plotted and traced, applied to real movement ──
const EasingCurve = () => {
  const reduce = useReducedMotion();
  const dotAnim = reduce ? { cx: toX(1), cy: toY(1) } : { cx: CXS, cy: CYS };
  const trackAnim = reduce ? { x: 150 } : { x: [0, 150, 0] };

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'auto 1fr',
        gap: '2rem',
        alignItems: 'center',
        padding: 'clamp(1.5rem, 4vw, 2.5rem)',
        background: light.panel,
        border: `1px solid ${light.line}`,
        borderRadius: '20px',
        boxShadow: '0 18px 50px rgba(28,28,24,0.06)',
        flexWrap: 'wrap',
      }}
    >
      <svg
        width={SIZE + PAD * 2}
        height={SIZE + PAD * 2}
        role="img"
        aria-label="Signature easing curve"
      >
        {/* Frame */}
        <rect
          x={PAD}
          y={PAD}
          width={SIZE}
          height={SIZE}
          fill="none"
          stroke={light.lineSoft}
          strokeWidth={1}
        />
        {/* Linear reference */}
        <line
          x1={PAD}
          y1={PAD + SIZE}
          x2={PAD + SIZE}
          y2={PAD}
          stroke={light.line}
          strokeDasharray="3 4"
          strokeWidth={1}
        />
        {/* The curve */}
        <motion.path
          d={PATH}
          fill="none"
          stroke={gold.pure}
          strokeWidth={2.5}
          strokeLinecap="round"
          initial={reduce ? undefined : { pathLength: 0 }}
          whileInView={reduce ? undefined : { pathLength: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 1.1, ease: motionTokens.ease }}
        />
        {/* Traveling dot */}
        <motion.circle
          r={5}
          fill={gold.display}
          animate={dotAnim}
          transition={reduce ? undefined : { duration: LOOP, repeat: Infinity, ease: 'linear' }}
        />
      </svg>

      <div style={{ minWidth: '220px', flex: 1 }}>
        <div
          style={{
            fontSize: '0.62rem',
            fontWeight: 800,
            letterSpacing: '0.24em',
            textTransform: 'uppercase',
            color: gold.label,
            marginBottom: '0.75rem',
          }}
        >
          Signature ease
        </div>
        <code
          style={{
            display: 'block',
            fontFamily: fonts.mono,
            fontSize: '0.82rem',
            color: light.ink,
            marginBottom: '1.5rem',
          }}
        >
          {motionTokens.easeCss}
        </code>

        {/* The same ease applied to motion */}
        <div
          style={{
            position: 'relative',
            height: '44px',
            borderRadius: '999px',
            background: gold.soft,
            border: `1px solid ${light.lineSoft}`,
            overflow: 'hidden',
          }}
        >
          <motion.span
            animate={trackAnim}
            transition={
              reduce
                ? undefined
                : { duration: LOOP, repeat: Infinity, ease: motionTokens.ease, times: [0, 0.5, 1] }
            }
            style={{
              position: 'absolute',
              top: '6px',
              left: '6px',
              width: '32px',
              height: '32px',
              borderRadius: '50%',
              background: gold.gradient,
              boxShadow: '0 6px 16px rgba(184,134,11,0.4)',
            }}
          />
        </div>
        <p style={{ fontSize: '0.78rem', color: light.muted, lineHeight: 1.6, marginTop: '1rem' }}>
          Every reveal, hover, and transition on the platform rides this one curve. It starts with
          intent and settles with calm.
        </p>
      </div>
    </div>
  );
};

export default EasingCurve;
