import React from 'react';
import { motion } from 'framer-motion';

import { light, gold, motionTokens, fonts } from '../brandKitTheme';

const BrandIdentityHero = () => (
  <header
    style={{
      minHeight: '92vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '7rem 2rem 6rem',
      position: 'relative',
      textAlign: 'center',
    }}
  >
    {/* Warm radial glow */}
    <div
      aria-hidden="true"
      style={{
        position: 'absolute',
        top: '38%',
        left: '50%',
        transform: 'translate(-50%, -50%)',
        width: '720px',
        maxWidth: '120vw',
        height: '720px',
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(184,134,11,0.12) 0%, transparent 66%)',
        pointerEvents: 'none',
      }}
    />

    {/* Floating brand mark */}
    <motion.img
      src="/favicon.svg"
      alt="Mind Light lighthouse mark"
      initial={{ opacity: 0, y: 20, scale: 0.9 }}
      animate={{ opacity: 1, y: [0, -12, 0], scale: 1 }}
      transition={{
        opacity: { duration: 0.8 },
        scale: { duration: 0.8, ease: motionTokens.ease },
        y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
      }}
      style={{
        height: 'clamp(64px, 9vw, 104px)',
        width: 'auto',
        marginBottom: '2rem',
        filter: 'drop-shadow(0 20px 30px rgba(28,28,24,0.18))',
        position: 'relative',
        zIndex: 1,
      }}
    />

    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.6, delay: 0.2 }}
      style={{
        fontSize: '0.68rem',
        fontWeight: 800,
        letterSpacing: '0.35em',
        color: gold.label,
        textTransform: 'uppercase',
        marginBottom: '1.5rem',
        position: 'relative',
        zIndex: 1,
      }}
    >
      Brand Kit
    </motion.div>

    <motion.h1
      initial={{ opacity: 0, y: 36 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 1, delay: 0.35, ease: motionTokens.ease }}
      style={{
        fontSize: 'clamp(2.5rem, 6vw, 5rem)',
        fontWeight: 200,
        letterSpacing: '-0.03em',
        lineHeight: 1.05,
        color: light.ink,
        maxWidth: '880px',
        position: 'relative',
        zIndex: 1,
      }}
    >
      Our visual{' '}
      <span
        style={{
          background: gold.gradient,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          fontWeight: 300,
        }}
      >
        language
      </span>
      .
    </motion.h1>

    <motion.p
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.8, delay: 0.65, ease: motionTokens.ease }}
      style={{
        fontSize: '1.1rem',
        color: light.muted,
        lineHeight: 1.8,
        maxWidth: '600px',
        marginTop: '1.5rem',
        fontWeight: 400,
        fontFamily: fonts.sans,
        position: 'relative',
        zIndex: 1,
      }}
    >
      The system that governs everything we build: the mark, the palette, the type, and the way it
      all moves. Hover, replay, and flip the theme to feel it.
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
      <span
        style={{
          fontSize: '0.6rem',
          letterSpacing: '0.3em',
          color: light.faint,
          fontWeight: 700,
          textTransform: 'uppercase',
        }}
      >
        Scroll
      </span>
      <motion.span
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

export default BrandIdentityHero;
