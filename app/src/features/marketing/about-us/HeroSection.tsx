import React from 'react';
import { motion } from 'framer-motion';

import { aboutTheme, aboutEase } from './aboutTheme';

// ═══════════ HERO (light / vellum) ═══════════
export const HeroSection = () => (
  <header
    style={{
      minHeight: '88vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      position: 'relative',
      padding: '8rem 2rem 4rem',
      textAlign: 'center',
    }}
  >
    {/* Warm radial light, the lighthouse glow on cream */}
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: '42%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '820px',
        maxWidth: '120vw',
        height: '820px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(184,134,11,0.10) 0%, transparent 68%)',
        pointerEvents: 'none',
      }}
    />

    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.15 }}
      style={{
        fontSize: '0.68rem',
        fontWeight: 800,
        letterSpacing: '0.35em',
        color: aboutTheme.goldLabel,
        textTransform: 'uppercase',
        marginBottom: '1.75rem',
        position: 'relative',
        zIndex: 1,
      }}
    >
      About Mind Light
    </motion.div>

    <motion.h1
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.3, ease: aboutEase }}
      style={{
        fontSize: 'clamp(2.5rem, 6vw, 5rem)',
        fontWeight: 200,
        letterSpacing: '-0.03em',
        lineHeight: 1.08,
        color: aboutTheme.ink,
        maxWidth: '900px',
        position: 'relative',
        zIndex: 1,
      }}
    >
      Helping those that help{' '}
      <span
        style={{
          background: 'linear-gradient(135deg, #B8860B, #D4AF37)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          fontWeight: 300,
        }}
      >
        the world
      </span>
      .
    </motion.h1>

    <motion.p
      initial={{ opacity: 0, y: 26 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.6, ease: aboutEase }}
      style={{
        fontSize: '1.12rem',
        color: aboutTheme.muted,
        lineHeight: 1.8,
        maxWidth: '640px',
        marginTop: '1.75rem',
        fontWeight: 400,
        position: 'relative',
        zIndex: 1,
      }}
    >
      A letter from our founder, and a walk through the long history of giving, from the temples of
      antiquity to the infrastructure we build today.
    </motion.p>

    {/* Scroll cue */}
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ delay: 1.4 }}
      style={{
        position: 'absolute',
        bottom: '2.5rem',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '0.5rem',
      }}
    >
      <div
        style={{
          fontSize: '0.6rem',
          letterSpacing: '0.3em',
          color: aboutTheme.faint,
          fontWeight: 700,
          textTransform: 'uppercase',
        }}
      >
        Scroll
      </div>
      <motion.div
        animate={{ y: [0, 8, 0] }}
        transition={{ repeat: Infinity, duration: 2, ease: 'easeInOut' }}
        style={{
          width: '1px',
          height: '30px',
          background: 'linear-gradient(to bottom, rgba(184,134,11,0.45), transparent)',
        }}
      />
    </motion.div>
  </header>
);
