import React, { useState } from 'react';
import { motion } from 'framer-motion';

import FadeSection from '@components/ui/FadeSection';
import { light, dark, gold, fonts, motionTokens } from '../brandKitTheme';
import TiltCard from '../components/TiltCard';

type Mode = 'light' | 'dark';

const skins = {
  light: {
    surface: light.panel,
    sunk: '#F3F1EA',
    ink: light.ink,
    muted: light.muted,
    line: light.line,
    mark: '/favicon.svg',
    markFilter: 'none',
  },
  dark: {
    surface: dark.panel,
    sunk: '#0A0808',
    ink: dark.ink,
    muted: dark.muted,
    line: dark.line,
    mark: '/favicon.svg',
    markFilter: 'brightness(0) invert(1)',
  },
} as const;

const ThemeToggle = ({ mode, onChange }: { mode: Mode; onChange: (m: Mode) => void }) => (
  <div
    role="tablist"
    aria-label="Theme"
    style={{
      display: 'inline-flex',
      padding: '4px',
      borderRadius: '999px',
      background: light.paper,
      border: `1px solid ${light.line}`,
      position: 'relative',
    }}
  >
    {(['light', 'dark'] as Mode[]).map((m) => (
      <button
        key={m}
        type="button"
        role="tab"
        aria-selected={mode === m}
        onClick={() => onChange(m)}
        style={{
          position: 'relative',
          zIndex: 1,
          padding: '0.45rem 1.25rem',
          fontSize: '0.72rem',
          fontWeight: 700,
          letterSpacing: '0.08em',
          textTransform: 'uppercase',
          color: mode === m ? '#fff' : light.muted,
          background: 'none',
          border: 'none',
          borderRadius: '999px',
          cursor: 'pointer',
          fontFamily: fonts.sans,
        }}
      >
        {mode === m && (
          <motion.span
            layoutId="theme-thumb"
            transition={motionTokens.spring}
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: -1,
              borderRadius: '999px',
              background: m === 'dark' ? '#1A1A1A' : gold.gradient,
            }}
          />
        )}
        {m}
      </button>
    ))}
  </div>
);

const PreviewSurface = ({ mode }: { mode: Mode }) => {
  const s = skins[mode];
  return (
    <motion.div
      animate={{ background: s.surface, borderColor: s.line }}
      transition={{ duration: 0.5, ease: motionTokens.ease }}
      style={{
        width: '100%',
        maxWidth: '440px',
        borderRadius: '20px',
        border: `1px solid ${s.line}`,
        padding: '1.6rem',
        boxShadow: '0 24px 60px rgba(28,28,24,0.14)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', marginBottom: '1.4rem' }}>
        <img src={s.mark} alt="" style={{ height: '24px', filter: s.markFilter }} />
        <motion.span animate={{ color: s.ink }} style={{ fontWeight: 700, fontSize: '0.9rem' }}>
          Grant Orchestrator
        </motion.span>
        <span
          style={{
            marginLeft: 'auto',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            fontSize: '0.58rem',
            fontWeight: 800,
            letterSpacing: '0.1em',
            color: '#10b981',
            textTransform: 'uppercase',
          }}
        >
          <span
            style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981' }}
          />
          Live
        </span>
      </div>

      {/* Progress */}
      <motion.div
        animate={{ color: s.muted }}
        style={{ fontSize: '0.72rem', marginBottom: '0.5rem' }}
      >
        Draft in progress
      </motion.div>
      <div style={{ height: '8px', borderRadius: '999px', background: s.sunk, overflow: 'hidden' }}>
        <motion.div
          initial={{ scaleX: 0 }}
          whileInView={{ scaleX: 0.78 }}
          viewport={{ once: true }}
          transition={{ duration: 0.9, ease: motionTokens.ease }}
          style={{
            height: '100%',
            borderRadius: '999px',
            background: gold.gradient,
            transformOrigin: 'left',
          }}
        />
      </div>

      {/* Stat chips */}
      <div style={{ display: 'flex', gap: '0.6rem', margin: '1.3rem 0' }}>
        {[
          { n: '12', l: 'Matches' },
          { n: '3', l: 'Due soon' },
        ].map((c) => (
          <motion.div
            key={c.l}
            animate={{ background: s.sunk }}
            style={{ flex: 1, padding: '0.8rem', borderRadius: '12px' }}
          >
            <motion.div animate={{ color: s.ink }} style={{ fontSize: '1.3rem', fontWeight: 300 }}>
              {c.n}
            </motion.div>
            <motion.div
              animate={{ color: s.muted }}
              style={{ fontSize: '0.62rem', letterSpacing: '0.05em' }}
            >
              {c.l}
            </motion.div>
          </motion.div>
        ))}
      </div>

      {/* Actions */}
      <div style={{ display: 'flex', gap: '0.6rem' }}>
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          style={{
            flex: 1,
            padding: '0.65rem',
            borderRadius: '10px',
            border: 'none',
            background: gold.gradient,
            color: '#1a1a1a',
            fontWeight: 700,
            fontSize: '0.75rem',
            cursor: 'pointer',
            fontFamily: fonts.sans,
          }}
        >
          Open
        </motion.button>
        <motion.button
          type="button"
          whileHover={{ y: -2 }}
          animate={{ color: s.ink, borderColor: s.line }}
          style={{
            flex: 1,
            padding: '0.65rem',
            borderRadius: '10px',
            border: `1px solid ${s.line}`,
            background: 'transparent',
            fontWeight: 700,
            fontSize: '0.75rem',
            cursor: 'pointer',
            fontFamily: fonts.sans,
          }}
        >
          Later
        </motion.button>
      </div>
    </motion.div>
  );
};

const ThemePreviewSection = () => {
  const [mode, setMode] = useState<Mode>('light');
  return (
    <section style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${light.lineSoft}` }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <FadeSection>
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: 800,
              letterSpacing: '0.26em',
              color: gold.label,
              textTransform: 'uppercase',
              marginBottom: '1.25rem',
            }}
          >
            Light and dark
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
              fontWeight: 200,
              letterSpacing: '-0.02em',
              color: light.ink,
              marginBottom: '0.9rem',
            }}
          >
            One surface, two skins.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: light.muted,
              lineHeight: 1.7,
              maxWidth: '560px',
              marginBottom: '2.25rem',
            }}
          >
            The product ships in a cinematic dark theme and a calm light theme. Flip the switch to
            watch a live workspace surface cross over. This is an interface preview.
          </p>
        </FadeSection>

        <FadeSection delay={0.05}>
          <div style={{ marginBottom: '2rem' }}>
            <ThemeToggle mode={mode} onChange={setMode} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'center', perspective: '1200px' }}>
            <TiltCard intensity={8} style={{ borderRadius: '20px', position: 'relative' }}>
              <PreviewSurface mode={mode} />
            </TiltCard>
          </div>
        </FadeSection>
      </div>
    </section>
  );
};

export default ThemePreviewSection;
