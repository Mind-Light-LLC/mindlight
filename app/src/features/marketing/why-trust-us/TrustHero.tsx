import React from 'react';
import { motion } from 'framer-motion';
import { sec } from '../security/securityTheme';

/**
 * TrustHero — light vellum hero for /why-trust-us, matching the Security and
 * Privacy pages. Keeps the page's original headline, restated in the light
 * aesthetic with the gold-gradient treatment.
 */

const GOLD_GRADIENT =
  'linear-gradient(180deg, #F4DD7E 0%, #E5C24E 26%, #D4AF37 50%, #B58B1A 74%, #8F6B0F 88%, #C9A02C 100%)';

const goldTextStyle = {
  backgroundImage: GOLD_GRADIENT,
  backgroundClip: 'text',
  WebkitBackgroundClip: 'text',
  color: 'transparent',
  WebkitTextFillColor: 'transparent',
} as const;

const TrustHero = (): JSX.Element => (
  <section style={{ padding: 'clamp(7rem, 12vh, 9rem) 1.5rem 3rem' }}>
    <motion.div
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      style={{ maxWidth: '1000px', margin: '0 auto' }}
    >
      <div
        style={{
          fontSize: '0.65rem',
          fontWeight: 800,
          letterSpacing: '0.26em',
          color: sec.goldLabel,
          textTransform: 'uppercase',
          marginBottom: '1.25rem',
        }}
      >
        Why Trust Us
      </div>
      <h1
        style={{
          fontSize: 'clamp(2.2rem, 5vw, 4rem)',
          fontWeight: 200,
          letterSpacing: '-0.03em',
          lineHeight: 1.12,
          color: sec.ink,
          margin: '0 0 1.25rem',
          maxWidth: '18ch',
        }}
      >
        Trust isn&apos;t claimed.
        <br />
        It&apos;s <span style={{ ...goldTextStyle, fontWeight: 300 }}>demonstrated</span>.
      </h1>
      <p
        style={{
          fontSize: 'clamp(1rem, 1.4vw, 1.15rem)',
          color: sec.muted,
          lineHeight: 1.7,
          maxWidth: '620px',
          margin: 0,
        }}
      >
        You should know who we are, how the technology works, and where the line sits. This page
        makes the case in plain terms, and links to the receipts.
      </p>
    </motion.div>
  </section>
);

export default TrustHero;
