import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck } from 'lucide-react';

import { sec, secEase, secFont } from '../securityTheme';
import { HERO_LEAD } from '../securityClaims';
import { useDevice } from '@contexts/DeviceContext';

const SecurityHero = () => {
  const { isMobile } = useDevice();
  return (
    <header
      style={{
        minHeight: '78vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '8rem 2rem 4rem',
        position: 'relative',
        textAlign: 'center',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '40%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '720px',
          maxWidth: '120vw',
          height: '720px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(184,134,11,0.10) 0%, transparent 66%)',
          pointerEvents: 'none',
        }}
      />

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.9 }}
        animate={{ opacity: 1, y: [0, -10, 0], scale: 1 }}
        transition={{
          opacity: { duration: 0.7 },
          scale: { duration: 0.7, ease: secEase },
          y: { duration: 5, repeat: Infinity, ease: 'easeInOut' },
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: '84px',
          height: '84px',
          borderRadius: '22px',
          marginBottom: '2rem',
          background: sec.panel,
          border: `1px solid ${sec.goldEdge}`,
          boxShadow: '0 20px 44px rgba(28,28,24,0.12)',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <ShieldCheck size={40} color={sec.gold} strokeWidth={1.5} />
      </motion.div>

      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6, delay: 0.2 }}
        style={{
          fontSize: secFont(0.68, isMobile),
          fontWeight: 800,
          letterSpacing: '0.35em',
          color: sec.goldLabel,
          textTransform: 'uppercase',
          marginBottom: '1.5rem',
          position: 'relative',
          zIndex: 1,
        }}
      >
        Security
      </motion.div>

      <motion.h1
        initial={{ opacity: 0, y: 36 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 1, delay: 0.35, ease: secEase }}
        style={{
          fontSize: 'clamp(2.4rem, 5.5vw, 4.6rem)',
          fontWeight: 200,
          letterSpacing: '-0.03em',
          lineHeight: 1.08,
          color: sec.ink,
          maxWidth: '880px',
          position: 'relative',
          zIndex: 1,
        }}
      >
        Security you can{' '}
        <span
          style={{
            background: sec.goldGradient,
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
            fontWeight: 300,
          }}
        >
          inspect
        </span>
        .
      </motion.h1>

      <motion.p
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.8, delay: 0.65, ease: secEase }}
        style={{
          fontSize: '1.1rem',
          color: sec.muted,
          lineHeight: 1.8,
          maxWidth: '620px',
          marginTop: '1.5rem',
          fontWeight: 400,
          position: 'relative',
          zIndex: 1,
        }}
      >
        {HERO_LEAD}
      </motion.p>
    </header>
  );
};

export default SecurityHero;
