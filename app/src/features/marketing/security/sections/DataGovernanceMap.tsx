import React from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';

import FadeSection from '@components/ui/FadeSection';
import { sec, secFont } from '../securityTheme';
import { GOVERNANCE_ROWS, GOVERNANCE_FLOW_NOTE } from '../securityData';
import type { GovernanceRow } from '../securityData';
import { useDevice } from '@contexts/DeviceContext';
import { mediaBelow } from '@styles/breakpoints';

/**
 * DataGovernanceMap — "Who can see your data", audience by audience.
 *
 * Replaces the engineer-oriented defense-in-depth stack with the question a
 * nonprofit actually asks: who sees what, what can they never see, and when
 * does data leave the workspace. One row per audience, with a "can see" and
 * a "never sees / your control" column. Content lives in securityData.tsx
 * and is grounded in docs/MIND_LIGHT_SECURITY_POLICY.md.
 */

const CELL_LABEL = {
  fontSize: '0.6rem',
  fontWeight: 800,
  letterSpacing: '0.22em',
  textTransform: 'uppercase',
  marginBottom: '0.45rem',
} as const;

const CELL_TEXT = {
  fontSize: '0.85rem',
  color: sec.inkSoft,
  lineHeight: 1.6,
  margin: 0,
} as const;

const GovernanceRowCard = ({
  row,
  index,
  isMobile,
}: {
  row: GovernanceRow;
  index: number;
  isMobile: boolean;
}): JSX.Element => (
  <motion.div
    initial={{ opacity: 0, y: 16 }}
    whileInView={{ opacity: 1, y: 0 }}
    viewport={{ once: true }}
    transition={{ duration: 0.5, delay: (index % 3) * 0.07 }}
    className="gov-row"
    style={{
      background: sec.paper,
      border: `1px solid ${sec.line}`,
      borderRadius: '16px',
      padding: '1.5rem',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem' }}>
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
          flexShrink: 0,
        }}
      >
        <row.icon size={20} color={sec.gold} strokeWidth={1.6} />
      </span>
      <div>
        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: sec.ink, margin: '0 0 0.2rem' }}>
          {row.who}
        </h3>
        <p style={{ fontSize: secFont(0.75, isMobile), color: sec.faint, margin: 0 }}>
          {row.whoNote}
        </p>
      </div>
    </div>

    <div>
      <div style={{ ...CELL_LABEL, fontSize: secFont(0.6, isMobile), color: sec.green }}>
        <Check size={11} strokeWidth={3} style={{ verticalAlign: '-1px', marginRight: '0.3rem' }} />
        Can see
      </div>
      <p style={CELL_TEXT}>{row.sees}</p>
    </div>

    <div>
      <div
        style={{
          ...CELL_LABEL,
          fontSize: secFont(0.6, isMobile),
          color: row.neverLabel === 'Never sees' ? sec.inkSoft : sec.goldLabel,
        }}
      >
        {row.neverLabel === 'Never sees' ? (
          <X size={11} strokeWidth={3} style={{ verticalAlign: '-1px', marginRight: '0.3rem' }} />
        ) : (
          <Check
            size={11}
            strokeWidth={3}
            style={{ verticalAlign: '-1px', marginRight: '0.3rem' }}
          />
        )}
        {row.neverLabel}
      </div>
      <p style={CELL_TEXT}>{row.never}</p>
    </div>
  </motion.div>
);

const DataGovernanceMap = () => {
  const { isMobile } = useDevice();
  return (
    <section style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${sec.lineSoft}` }}>
      <style>
        {`
        .gov-row {
          display: grid;
          grid-template-columns: minmax(190px, 250px) 1fr 1fr;
          gap: 1.5rem;
          align-items: start;
        }
        @media ${mediaBelow('md')} {
          .gov-row { grid-template-columns: 1fr; gap: 1rem; }
        }
      `}
      </style>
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
            Your data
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
            Who can see your data.
          </h2>
          <p
            style={{
              fontSize: '1rem',
              color: sec.muted,
              lineHeight: 1.7,
              maxWidth: '580px',
              marginBottom: '2.5rem',
            }}
          >
            Access is a governance question before it is a technical one. Audience by audience, here
            is what each party can see and where the line sits.
          </p>
        </FadeSection>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {GOVERNANCE_ROWS.map((row, i) => (
            <GovernanceRowCard key={row.who} row={row} index={i} isMobile={isMobile} />
          ))}
        </div>

        <motion.p
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          style={{
            marginTop: '1.5rem',
            padding: '1.1rem 1.4rem',
            background: sec.goldSoft,
            border: `1px solid ${sec.goldEdge}`,
            borderRadius: '12px',
            fontSize: '0.88rem',
            color: sec.inkSoft,
            lineHeight: 1.6,
          }}
        >
          {GOVERNANCE_FLOW_NOTE}
        </motion.p>
      </div>
    </section>
  );
};

export default DataGovernanceMap;
