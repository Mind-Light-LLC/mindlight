import React from 'react';
import { motion } from 'framer-motion';

import FadeSection from '@components/ui/FadeSection';
import { light, gold, fonts } from '../brandKitTheme';

const TYPOGRAPHY_SAMPLES = [
  {
    weight: 200,
    label: 'ExtraLight',
    sample: 'Helping those that help the world.',
    size: '2.6rem',
    tracking: '-0.03em',
    usage: 'Hero headlines, page titles',
  },
  {
    weight: 300,
    label: 'Light',
    sample: 'Build the operating system for social impact.',
    size: '1.9rem',
    tracking: '-0.02em',
    usage: 'Section headlines, feature titles',
  },
  {
    weight: 400,
    label: 'Regular',
    sample: 'AI-powered tools that help nonprofits find grants and tell their stories.',
    size: '1rem',
    tracking: '0',
    usage: 'Body text, descriptions',
  },
  {
    weight: 600,
    label: 'SemiBold',
    sample: 'Platform Guide / Our Data / About Us',
    size: '0.95rem',
    tracking: '0',
    usage: 'Navigation labels, card titles',
  },
  {
    weight: 700,
    label: 'Bold',
    sample: 'Donor Management',
    size: '0.9rem',
    tracking: '0',
    usage: 'Section labels, table headers',
  },
  {
    weight: 800,
    label: 'ExtraBold',
    sample: 'EXPLORE THE MAP',
    size: '0.8rem',
    tracking: '0.08em',
    usage: 'CTA buttons, uppercase tags',
  },
] as const;

const SIZE_SCALE = [
  { token: '--text-xs', val: '0.65rem' },
  { token: '--text-sm', val: '0.75rem' },
  { token: '--text-base', val: '0.85rem' },
  { token: '--text-lg', val: '1rem' },
  { token: '--text-xl', val: '1.1rem' },
  { token: '--text-2xl', val: '1.2rem' },
  { token: '--text-3xl', val: '1.5rem' },
  { token: '--text-4xl', val: '1.8rem' },
] as const;

const TypographySection = () => (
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
          Typography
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
          Manrope, our voice in type.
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
          One geometric sans across every surface. ExtraLight at 200 for cinematic headlines, 700 to
          800 for CTAs and labels. Hover any row to feel its weight lift.
        </p>
      </FadeSection>

      {TYPOGRAPHY_SAMPLES.map((item, i) => (
        <FadeSection key={item.label} delay={i * 0.05}>
          <motion.div
            whileHover={{ x: 8 }}
            transition={{ type: 'spring', stiffness: 300, damping: 24 }}
            style={{
              display: 'grid',
              gridTemplateColumns: '92px 1fr 170px',
              alignItems: 'baseline',
              gap: '1.5rem',
              padding: '1.2rem 0',
              borderBottom: `1px solid ${light.lineSoft}`,
            }}
          >
            <div
              style={{
                fontSize: '0.6rem',
                color: light.faint,
                fontWeight: 600,
                letterSpacing: '0.05em',
              }}
            >
              {item.weight}
              <br />
              <span style={{ color: light.faint, opacity: 0.7 }}>{item.label}</span>
            </div>
            <div
              style={{
                fontWeight: item.weight,
                fontSize: item.size,
                color: light.ink,
                letterSpacing: item.tracking,
                lineHeight: 1.3,
              }}
            >
              {item.sample}
            </div>
            <div
              style={{
                fontSize: '0.6rem',
                color: light.faint,
                fontFamily: fonts.mono,
                lineHeight: 1.6,
              }}
            >
              {item.usage}
            </div>
          </motion.div>
        </FadeSection>
      ))}

      <FadeSection style={{ marginTop: '3rem' }}>
        <div
          style={{
            fontSize: '0.65rem',
            fontWeight: 700,
            letterSpacing: '0.2em',
            color: light.faint,
            textTransform: 'uppercase',
            marginBottom: '1rem',
          }}
        >
          Size scale
        </div>
      </FadeSection>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))',
          gap: '0.75rem',
        }}
      >
        {SIZE_SCALE.map((s, i) => (
          <motion.div
            key={s.token}
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.04 }}
            whileHover={{ y: -4, borderColor: gold.edge }}
            style={{
              padding: '0.75rem',
              background: light.panel,
              border: `1px solid ${light.line}`,
              borderRadius: '10px',
              textAlign: 'center',
            }}
          >
            <div
              style={{ fontSize: s.val, color: light.ink, fontWeight: 600, marginBottom: '0.3rem' }}
            >
              Aa
            </div>
            <code
              style={{
                fontSize: '0.5rem',
                color: light.faint,
                fontFamily: fonts.mono,
                display: 'block',
              }}
            >
              {s.token}
            </code>
            <div style={{ fontSize: '0.5rem', color: light.faint, marginTop: '0.15rem' }}>
              {s.val}
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default TypographySection;
