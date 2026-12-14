import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

import FadeSection from '@components/ui/FadeSection';
import { sec, secEase, secFont } from '../securityTheme';
import { COVERAGE, type CoverageFact } from '../securityData';
import { useDevice } from '@contexts/DeviceContext';

const SIZE = 132;
const STROKE = 11;
const R = (SIZE - STROKE) / 2;
const CIRC = 2 * Math.PI * R;

const Dial = ({ fact, idx, reduce }: { fact: CoverageFact; idx: number; reduce: boolean }) => {
  const target = CIRC * (1 - fact.value / 100);
  const gradId = `sec-dial-${idx}`;
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        gap: '0.85rem',
      }}
    >
      <div style={{ position: 'relative', width: SIZE, height: SIZE }}>
        <svg width={SIZE} height={SIZE} style={{ transform: 'rotate(-90deg)' }}>
          <defs>
            <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#B8860B" />
              <stop offset="100%" stopColor="#D4AF37" />
            </linearGradient>
          </defs>
          <circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={sec.lineSoft}
            strokeWidth={STROKE}
          />
          <motion.circle
            cx={SIZE / 2}
            cy={SIZE / 2}
            r={R}
            fill="none"
            stroke={`url(#${gradId})`}
            strokeWidth={STROKE}
            strokeLinecap="round"
            strokeDasharray={CIRC}
            initial={{ strokeDashoffset: reduce ? target : CIRC }}
            whileInView={{ strokeDashoffset: target }}
            viewport={{ once: true }}
            transition={{ duration: reduce ? 0 : 1.2, ease: secEase }}
          />
        </svg>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '1.6rem',
            fontWeight: 300,
            color: sec.ink,
          }}
        >
          {fact.display}
        </div>
      </div>
    </div>
  );
};

const StatCard = ({ fact }: { fact: CoverageFact }) => (
  <div
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      textAlign: 'center',
      gap: '0.85rem',
    }}
  >
    <div
      style={{
        width: SIZE,
        height: SIZE,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: `2px dashed ${sec.goldEdge}`,
        background: sec.goldSoft,
      }}
    >
      <span
        style={{
          fontSize: '1.5rem',
          fontWeight: 700,
          background: sec.goldGradient,
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
        }}
      >
        {fact.display}
      </span>
    </div>
  </div>
);

const CoverageCharts = () => {
  const reduce = useReducedMotion() ?? false;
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
            By the numbers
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
            What the controls add up to.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: sec.muted,
              lineHeight: 1.7,
              maxWidth: '560px',
              marginBottom: '2.5rem',
            }}
          >
            Specific, checkable facts. No invented percentages.
          </p>
        </FadeSection>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '1.25rem',
          }}
        >
          {COVERAGE.map((fact, i) => (
            <motion.div
              key={fact.label}
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: i * 0.08 }}
              whileHover={{ y: -6, boxShadow: '0 20px 44px rgba(28,28,24,0.10)' }}
              style={{
                padding: '1.75rem 1.4rem',
                background: sec.panel,
                border: `1px solid ${sec.line}`,
                borderRadius: '18px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1.1rem',
              }}
            >
              {fact.kind === 'dial' ? (
                <Dial fact={fact} idx={i} reduce={reduce} />
              ) : (
                <StatCard fact={fact} />
              )}
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    color: sec.ink,
                    lineHeight: 1.35,
                    marginBottom: '0.35rem',
                  }}
                >
                  {fact.label}
                </div>
                <div
                  style={{ fontSize: secFont(0.74, isMobile), color: sec.muted, lineHeight: 1.5 }}
                >
                  {fact.note}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default CoverageCharts;
