import React from 'react';
import { motion } from 'framer-motion';
import { Info } from 'lucide-react';

import FadeSection from '@components/ui/FadeSection';
import { sec, secFont } from '../securityTheme';
import { STANDARDS, CLEARANCE_NOTE } from '../securityData';
import { useDevice } from '@contexts/DeviceContext';

const ClearancesSection = () => {
  const { isMobile } = useDevice();
  return (
    <section style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${sec.lineSoft}` }}>
      <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
        <FadeSection>
          <div
            style={{
              fontSize: secFont(0.65, isMobile),
              fontWeight: 800,
              letterSpacing: '0.26em',
              color: sec.goldLabel,
              textTransform: 'uppercase',
              marginBottom: '1.25rem',
            }}
          >
            Standards and clearances
          </div>
          <h2
            style={{
              fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)',
              fontWeight: 200,
              letterSpacing: '-0.02em',
              color: sec.ink,
              marginBottom: '0.9rem',
            }}
          >
            The bar we build to.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: sec.muted,
              lineHeight: 1.7,
              maxWidth: '600px',
              marginBottom: '2.25rem',
            }}
          >
            Each standard below is attributed to the provider or layer that holds it. We name the
            source so nothing reads as a claim we have not earned.
          </p>
        </FadeSection>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
          }}
        >
          {STANDARDS.map((s, i) => (
            <motion.div
              key={s.name}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.06 }}
              whileHover={{ y: -6, boxShadow: '0 20px 44px rgba(28,28,24,0.10)' }}
              style={{
                padding: '1.5rem 1.4rem',
                background: sec.panel,
                border: `1px solid ${sec.line}`,
                borderRadius: '16px',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.7rem',
              }}
            >
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '40px',
                  height: '40px',
                  borderRadius: '11px',
                  background: sec.goldSoft,
                  border: `1px solid ${sec.goldEdge}`,
                }}
              >
                <s.icon size={20} color={sec.gold} strokeWidth={1.6} />
              </span>
              <div>
                <div style={{ fontSize: '1rem', fontWeight: 700, color: sec.ink }}>{s.name}</div>
                <div
                  style={{
                    fontSize: secFont(0.62, isMobile),
                    fontWeight: 800,
                    letterSpacing: '0.12em',
                    textTransform: 'uppercase',
                    color: sec.goldLabel,
                    marginTop: '0.15rem',
                  }}
                >
                  {s.scope}
                </div>
              </div>
              <p
                style={{
                  fontSize: secFont(0.78, isMobile),
                  color: sec.muted,
                  lineHeight: 1.55,
                  margin: 0,
                }}
              >
                {s.note}
              </p>
            </motion.div>
          ))}
        </div>

        <FadeSection delay={0.1}>
          <div
            style={{
              display: 'flex',
              gap: '0.85rem',
              alignItems: 'flex-start',
              marginTop: '1.5rem',
              padding: '1.1rem 1.25rem',
              background: sec.goldSoft,
              border: `1px solid ${sec.goldEdge}`,
              borderRadius: '14px',
            }}
          >
            <Info
              size={18}
              color={sec.goldLabel}
              strokeWidth={1.8}
              style={{ flexShrink: 0, marginTop: '2px' }}
            />
            <p style={{ fontSize: '0.85rem', color: sec.inkSoft, lineHeight: 1.6, margin: 0 }}>
              {CLEARANCE_NOTE}
            </p>
          </div>
        </FadeSection>
      </div>
    </section>
  );
};

export default ClearancesSection;
