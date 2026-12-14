import React, { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';

import FadeSection from '@components/ui/FadeSection';
import { sec, secFont } from '../securityTheme';
import { PRACTICES } from '../securityData';
import type { Practice } from '../securityData';
import { useDevice } from '@contexts/DeviceContext';

/**
 * PracticesGrid — the "Controls we hold ourselves to" section.
 *
 * Each card is a click-to-expand disclosure: the face carries the one-line
 * control, and expanding reveals "how it works" mechanism notes grounded in
 * docs/MIND_LIGHT_SECURITY_POLICY.md. Cards toggle independently and are
 * keyboard operable (real buttons with aria-expanded).
 */

interface PracticeCardProps {
  practice: Practice;
  index: number;
}

const PracticeCard = ({ practice, index }: PracticeCardProps): JSX.Element => {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const { isMobile } = useDevice();
  const bodyId = `practice-how-${index}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.5, delay: (index % 4) * 0.06 }}
      whileHover={{ y: -6, borderColor: sec.goldEdge }}
      style={{
        padding: '1.6rem',
        background: sec.paper,
        border: `1px solid ${open ? sec.goldEdge : sec.line}`,
        borderRadius: '16px',
        alignSelf: 'start',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={bodyId}
        style={{
          display: 'block',
          width: '100%',
          background: 'none',
          border: 'none',
          padding: 0,
          margin: 0,
          textAlign: 'left',
          font: 'inherit',
          color: 'inherit',
          cursor: 'pointer',
        }}
      >
        <span
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            marginBottom: '1rem',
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
            <practice.icon size={20} color={sec.gold} strokeWidth={1.6} />
          </span>
          <ChevronIndicator open={open} />
        </span>
        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: sec.ink, margin: '0 0 0.5rem' }}>
          {practice.title}
        </h3>
        <p style={{ fontSize: '0.82rem', color: sec.muted, lineHeight: 1.6, margin: 0 }}>
          {practice.detail}
        </p>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={bodyId}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.4, 0, 0.2, 1] }}
            style={{ overflow: 'hidden' }}
          >
            <div
              style={{
                margin: '1rem 0 0',
                paddingTop: '1rem',
                borderTop: `1px solid ${sec.lineSoft}`,
              }}
            >
              <div
                style={{
                  fontSize: secFont(0.6, isMobile),
                  fontWeight: 800,
                  letterSpacing: '0.22em',
                  color: sec.goldLabel,
                  textTransform: 'uppercase',
                  marginBottom: '0.6rem',
                }}
              >
                How it works
              </div>
              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: 'none',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                {practice.how.map((line) => (
                  <li
                    key={line}
                    style={{
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: '0.5rem',
                      fontSize: '0.8rem',
                      color: sec.muted,
                      lineHeight: 1.55,
                    }}
                  >
                    <span
                      aria-hidden="true"
                      style={{
                        width: '5px',
                        height: '5px',
                        borderRadius: '50%',
                        background: sec.gold,
                        flexShrink: 0,
                        marginTop: '7px',
                      }}
                    />
                    {line}
                  </li>
                ))}
              </ul>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

const ChevronIndicator = ({ open }: { open: boolean }): JSX.Element => (
  <span
    aria-hidden="true"
    style={{
      display: 'inline-flex',
      color: sec.goldLabel,
      transform: open ? 'rotate(180deg)' : 'none',
      transition: 'transform 0.25s ease',
    }}
  >
    <ChevronDown size={18} strokeWidth={2} />
  </span>
);

const PracticesGrid = () => {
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
            Practices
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
            Controls we hold ourselves to.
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
            The day-to-day discipline behind the architecture. Select any control to see how it
            works.
          </p>
        </FadeSection>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: '1.25rem',
            alignItems: 'start',
          }}
        >
          {PRACTICES.map((p, i) => (
            <PracticeCard key={p.title} practice={p} index={i} />
          ))}
        </div>
      </div>
    </section>
  );
};

export default PracticesGrid;
