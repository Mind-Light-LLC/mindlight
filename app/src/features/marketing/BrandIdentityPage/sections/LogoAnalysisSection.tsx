import React, { useState } from 'react';
import { motion } from 'framer-motion';

import FadeSection from '@components/ui/FadeSection';
import { light, gold, dark, fonts } from '../brandKitTheme';
import TiltCard from '../components/TiltCard';
import LogoUsageDiagram from '../components/LogoUsageDiagram';

const VARIANTS = [
  {
    id: 'light',
    label: 'Light',
    bg: light.panel,
    edge: light.line,
    logo: '/images/mind-light-logo.svg',
    note: 'Black fill on vellum and white surfaces',
  },
  {
    id: 'dark',
    label: 'Dark',
    bg: dark.bg,
    edge: dark.line,
    logo: '/images/mind-light-logo-white.svg',
    note: 'White fill on obsidian surfaces',
  },
] as const;

const SPECS = [
  { label: 'Format', value: 'SVG vector, PNG raster' },
  { label: 'Original size', value: '1024 x 1024 pt' },
  { label: 'Min display', value: '32px nav, 16px favicon' },
  { label: 'Tracing', value: 'Potrace 1.16' },
  { label: 'Fill rule', value: 'Non-zero winding' },
  { label: 'Clear space', value: '2x cap-height all sides' },
] as const;

const LogoAnalysisSection = () => {
  const [variantId, setVariantId] = useState<'light' | 'dark'>('light');
  const active = VARIANTS.find((v) => v.id === variantId) ?? VARIANTS[0];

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
            Logo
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
            The Mind Light wordmark.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: light.muted,
              lineHeight: 1.75,
              maxWidth: '600px',
              marginBottom: '2.5rem',
            }}
          >
            A stacked typographic wordmark, MIND above LIGHT, drawn as a 1024pt vector for crisp
            edges at any size. The uppercase letterforms carry institutional weight, and generous
            tracking keeps it legible down to favicon scale.
          </p>
        </FadeSection>

        <FadeSection delay={0.08}>
          <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.5rem' }}>
            {VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                onClick={() => setVariantId(v.id)}
                style={{
                  padding: '0.5rem 1.25rem',
                  background: variantId === v.id ? gold.soft : light.paper,
                  border: `1px solid ${variantId === v.id ? gold.edge : light.line}`,
                  borderRadius: '999px',
                  color: variantId === v.id ? gold.label : light.muted,
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  cursor: 'pointer',
                  fontFamily: fonts.sans,
                }}
              >
                {v.label}
              </button>
            ))}
          </div>
        </FadeSection>

        <FadeSection delay={0.12}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
              gap: '2rem',
            }}
          >
            <div style={{ perspective: '1000px' }}>
              <TiltCard intensity={12} glare style={{ borderRadius: '16px', position: 'relative' }}>
                <motion.div
                  key={variantId}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.4 }}
                  style={{
                    padding: '4rem 3rem',
                    background: active.bg,
                    borderRadius: '16px',
                    border: `1px solid ${active.edge}`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    minHeight: '220px',
                    position: 'relative',
                  }}
                >
                  <img
                    src={active.logo}
                    alt="Mind Light wordmark"
                    style={{ height: '96px', width: 'auto' }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      inset: '1.5rem',
                      border: `1px dashed ${gold.edge}`,
                      borderRadius: '8px',
                      pointerEvents: 'none',
                    }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: '1rem',
                      right: '1rem',
                      fontSize: '0.55rem',
                      color: gold.label,
                      letterSpacing: '0.1em',
                      fontWeight: 700,
                    }}
                  >
                    CLEAR SPACE
                  </span>
                </motion.div>
              </TiltCard>
              <div
                style={{
                  fontSize: '0.72rem',
                  color: light.muted,
                  marginTop: '0.75rem',
                  fontWeight: 500,
                }}
              >
                {active.note}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {SPECS.map((spec, i) => (
                <motion.div
                  key={spec.label}
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.15 + i * 0.06 }}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.6rem 0',
                    borderBottom: `1px solid ${light.lineSoft}`,
                  }}
                >
                  <span style={{ fontSize: '0.78rem', color: light.muted, fontWeight: 500 }}>
                    {spec.label}
                  </span>
                  <code
                    style={{
                      fontSize: '0.7rem',
                      color: light.ink,
                      fontFamily: fonts.mono,
                      background: light.paper,
                      padding: '0.2rem 0.5rem',
                      borderRadius: '6px',
                      border: `1px solid ${light.line}`,
                    }}
                  >
                    {spec.value}
                  </code>
                </motion.div>
              ))}
            </div>
          </div>
        </FadeSection>

        <FadeSection delay={0.2} style={{ marginTop: '2.5rem' }}>
          <LogoUsageDiagram />
        </FadeSection>
      </div>
    </section>
  );
};

export default LogoAnalysisSection;
