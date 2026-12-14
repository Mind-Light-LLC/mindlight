import React from 'react';
import { motion } from 'framer-motion';
import { Check, X } from 'lucide-react';
import { sec } from '../security/securityTheme';
import { mediaBelow } from '@styles/breakpoints';

/**
 * TrustCompare — "elsewhere vs here", row by row. The vs-other-providers case
 * in the same row pattern as the Security page's governance map: what the
 * fragmented status quo costs, against what one workspace makes possible.
 * Fair by construction: no competitors named, only the shape of the problem.
 */

interface CompareRow {
  area: string;
  elsewhere: string;
  here: string;
}

const ROWS: CompareRow[] = [
  {
    area: 'Your donor records',
    elsewhere: 'One tool among many, exported by hand for every report.',
    here: 'Live in the same workspace your reports and thank-yous draw from.',
  },
  {
    area: 'Grant writing',
    elsewhere: 'A blank page, and a hunt for numbers across five systems.',
    here: 'Phil drafts from your outcomes, with every claim cited to a record.',
  },
  {
    area: 'Financial proof',
    elsewhere: 'Spreadsheets reconciled at midnight before the board meeting.',
    here: 'A ledger that reconciles as you work, ready to show any funder.',
  },
  {
    area: 'The AI',
    elsewhere: 'A separate assistant with none of your context.',
    here: 'Grounded in your records at the moment of the task, and trained on none of them.',
  },
  {
    area: 'Trust signals',
    elsewhere: 'Badges and placements that can be bought.',
    here: 'Verification earned only through transparency. No tier or payment moves it.',
  },
];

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

const TrustCompare = (): JSX.Element => (
  <section style={{ padding: '4rem 1.5rem', borderTop: `1px solid ${sec.lineSoft}` }}>
    <style>
      {`
        .wtu-row {
          display: grid;
          grid-template-columns: minmax(170px, 220px) 1fr 1fr;
          gap: 1.5rem;
          align-items: start;
        }
        @media ${mediaBelow('md')} {
          .wtu-row { grid-template-columns: 1fr; gap: 1rem; }
        }
      `}
    </style>
    <div style={{ maxWidth: '1000px', margin: '0 auto' }}>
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
        The difference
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
        The same work, without the scatter.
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
        None of this requires magic. It requires your records living in one place, and an AI wired
        to them with your hand on the approval.
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        {ROWS.map((row, i) => (
          <motion.div
            key={row.area}
            initial={{ opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: (i % 3) * 0.07 }}
            className="wtu-row"
            style={{
              background: sec.paper,
              border: `1px solid ${sec.line}`,
              borderRadius: '16px',
              padding: '1.5rem',
            }}
          >
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: sec.ink, margin: 0 }}>
              {row.area}
            </h3>
            <div>
              <div style={{ ...CELL_LABEL, color: sec.faint }}>
                <X
                  size={11}
                  strokeWidth={3}
                  style={{ verticalAlign: '-1px', marginRight: '0.3rem' }}
                />
                Elsewhere
              </div>
              <p style={{ ...CELL_TEXT, color: sec.muted }}>{row.elsewhere}</p>
            </div>
            <div>
              <div style={{ ...CELL_LABEL, color: sec.goldLabel }}>
                <Check
                  size={11}
                  strokeWidth={3}
                  style={{ verticalAlign: '-1px', marginRight: '0.3rem' }}
                />
                With Mind Light
              </div>
              <p style={CELL_TEXT}>{row.here}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  </section>
);

export default TrustCompare;
