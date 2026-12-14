import React from 'react';
import { motion } from 'framer-motion';

import ColorSwatch from '../components/ColorSwatch';
import FadeSection from '@components/ui/FadeSection';
import { light, gold, fonts } from '../brandKitTheme';

const GroupLabel = ({ children }: { children: React.ReactNode }) => (
  <FadeSection>
    <div
      style={{
        fontSize: '0.65rem',
        fontWeight: 700,
        letterSpacing: '0.2em',
        color: light.faint,
        textTransform: 'uppercase',
        margin: '0 0 1rem',
      }}
    >
      {children}
    </div>
  </FadeSection>
);

const grid: React.CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
  gap: '1.25rem',
  marginBottom: '2.5rem',
};

const ColorPaletteSection = () => (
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
          Color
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
          Gold and obsidian.
        </h2>
        <p
          style={{
            fontSize: '1rem',
            color: light.muted,
            lineHeight: 1.7,
            maxWidth: '580px',
            marginBottom: '1rem',
          }}
        >
          One heritage gold carries every accent. Deep obsidian anchors the dark theme, and vellum
          carries the light one, the same cream you see behind this page. Click any swatch to copy
          its value.
        </p>
      </FadeSection>

      <GroupLabel>Primary</GroupLabel>
      <div style={grid}>
        <ColorSwatch
          hex="#D4AF37"
          name="Heritage Gold"
          token="--accent-gold"
          usage="Accent, CTAs, active states"
          delay={0}
        />
        <ColorSwatch
          hex="#0A0808"
          name="Obsidian"
          token="--bg-primary"
          usage="Dark theme canvas"
          delay={0.06}
        />
        <ColorSwatch
          hex="#F5F5F0"
          name="Vellum"
          token="--color-vellum"
          usage="Light theme canvas"
          delay={0.12}
        />
        <ColorSwatch
          hex="#FFFFFF"
          name="Pure White"
          token="--color-white"
          usage="Card fills, text on dark"
          delay={0.18}
        />
      </div>

      <GroupLabel>Surfaces</GroupLabel>
      <div style={grid}>
        <ColorSwatch
          hex="#111111"
          name="Surface Dark"
          token="--bg-secondary"
          usage="Elevated panels, sidebar"
          delay={0}
        />
        <ColorSwatch
          hex="#1A1A1A"
          name="Surface Lifted"
          token="--bg-tertiary"
          usage="Cards, modals, inputs"
          delay={0.06}
        />
        <ColorSwatch
          hex="#FBFAF6"
          name="Paper"
          token="--surface-paper"
          usage="Raised light surfaces"
          delay={0.12}
        />
      </div>

      <GroupLabel>Gold tints</GroupLabel>
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginBottom: '2.5rem' }}>
        {[5, 10, 15, 20, 30].map((pct, i) => (
          <motion.div
            key={pct}
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: i * 0.06 }}
            whileHover={{ y: -4 }}
            style={{
              width: '96px',
              height: '70px',
              background: `rgba(212, 175, 55, ${pct / 100})`,
              borderRadius: '10px',
              border: `1px solid ${light.line}`,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'center',
              paddingBottom: '0.4rem',
            }}
          >
            <code style={{ fontSize: '0.55rem', color: light.muted, fontFamily: fonts.mono }}>
              {pct}%
            </code>
          </motion.div>
        ))}
      </div>

      <GroupLabel>Semantic</GroupLabel>
      <div style={{ ...grid, marginBottom: 0 }}>
        <ColorSwatch
          hex="#10B981"
          name="Success"
          token="--color-success"
          usage="Live status, confirmations"
          delay={0}
        />
        <ColorSwatch
          hex="#F59E0B"
          name="Warning"
          token="--color-warning"
          usage="Building status, alerts"
          delay={0.06}
        />
        <ColorSwatch
          hex="#EF4444"
          name="Error"
          token="--color-error"
          usage="Destructive actions, errors"
          delay={0.12}
        />
        <ColorSwatch
          hex="#3B82F6"
          name="Info"
          token="--color-info"
          usage="Informational states, links"
          delay={0.18}
        />
      </div>
    </div>
  </section>
);

export default ColorPaletteSection;
