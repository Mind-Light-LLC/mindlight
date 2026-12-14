import React from 'react';
import { motion } from 'framer-motion';

import { aboutTheme, aboutEase } from './aboutTheme';
import type { PhilanthropyEra } from './philanthropyEras';

export interface TimelineStageProps {
  era: PhilanthropyEra;
  index: number;
  total: number;
  reducedMotion: boolean;
}

const pad = (n: number) => String(n).padStart(2, '0');

// ── The active era panel, cross-faded by the parent AnimatePresence ──
export const TimelineStage = ({ era, index, total, reducedMotion }: TimelineStageProps) => (
  <motion.div
    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 24 }}
    animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -16 }}
    transition={{ duration: 0.5, ease: aboutEase }}
    aria-live="polite"
    style={{
      background: aboutTheme.panel,
      border: `1px solid ${aboutTheme.line}`,
      borderRadius: '20px',
      padding: 'clamp(1.75rem, 4vw, 3rem)',
      boxShadow: '0 18px 50px rgba(28, 28, 24, 0.06)',
      minHeight: '300px',
    }}
  >
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: '1rem',
        marginBottom: '1.5rem',
      }}
    >
      <span
        style={{
          fontSize: '0.7rem',
          fontWeight: 800,
          letterSpacing: '0.28em',
          textTransform: 'uppercase',
          color: aboutTheme.goldLabel,
        }}
      >
        {era.time}
      </span>
      <span
        style={{
          fontFamily: '"JetBrains Mono", "SF Mono", Consolas, monospace',
          fontSize: '0.72rem',
          color: aboutTheme.faint,
          letterSpacing: '0.08em',
        }}
      >
        {pad(index + 1)} / {pad(total)}
      </span>
    </div>

    <h3
      style={{
        fontSize: 'clamp(1.6rem, 3.2vw, 2.3rem)',
        fontWeight: 200,
        letterSpacing: '-0.02em',
        lineHeight: 1.15,
        color: aboutTheme.ink,
        margin: '0 0 1.25rem',
      }}
    >
      {era.title}
    </h3>

    <p
      style={{
        fontSize: '1.04rem',
        lineHeight: 1.85,
        color: aboutTheme.inkSoft,
        fontWeight: 400,
        maxWidth: '620px',
        margin: '0 0 1.75rem',
      }}
    >
      {era.body}
    </p>

    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
        padding: '0.55rem 1rem',
        borderRadius: '999px',
        background: aboutTheme.goldSoft,
        border: `1px solid ${aboutTheme.goldEdge}`,
      }}
    >
      <span
        aria-hidden="true"
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          background: aboutTheme.gold,
          flexShrink: 0,
        }}
      />
      <span
        style={{
          fontSize: '0.82rem',
          fontWeight: 600,
          color: aboutTheme.goldLabel,
          letterSpacing: '0.01em',
        }}
      >
        {era.marker}
      </span>
    </div>
  </motion.div>
);
