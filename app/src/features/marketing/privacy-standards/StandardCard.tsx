import React, { useId, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { C, cardVariants, easeOut } from './privacyStandardsStyles';

interface StandardCardProps {
  /** Animated mini-diagram for this standard (see StandardFigure). */
  figure: React.ReactNode;
  title: string;
  summary: string;
  detail: string;
}

/**
 * Privacy standard, shown as a tight summary that expands on click to the full
 * detail. Keyboard accessible (button + aria-expanded/controls) and respects
 * prefers-reduced-motion (the reveal becomes an instant fade with no height
 * animation). Visual language matches the light-vellum tokens in
 * privacyStandardsStyles: the card gains a gold border and lifted shadow while
 * open. The `.std-card` class drives the figure's hover/focus animation.
 */
const StandardCard: React.FC<StandardCardProps> = ({ figure, title, summary, detail }) => {
  const [open, setOpen] = useState(false);
  const reduceMotion = useReducedMotion();
  const panelId = useId();

  return (
    <motion.div
      className="std-card"
      variants={cardVariants}
      whileHover={{ y: -3, boxShadow: C.shadowHover }}
      style={{
        background: C.card,
        border: `1px solid ${open ? 'rgba(212, 175, 55, 0.45)' : C.border}`,
        borderRadius: '24px',
        boxShadow: open ? C.shadowHover : C.shadow,
        display: 'flex',
        flexDirection: 'column',
        transition: 'transform 0.2s ease, box-shadow 0.2s ease, border-color 0.2s ease',
      }}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls={panelId}
        style={{
          appearance: 'none',
          background: 'transparent',
          border: 'none',
          textAlign: 'left',
          cursor: 'pointer',
          width: '100%',
          color: 'inherit',
          font: 'inherit',
          padding: '2.5rem 2rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '1.25rem',
        }}
      >
        <div
          style={{
            borderRadius: '16px',
            background: 'rgba(212, 175, 55, 0.06)',
            border: '1px solid rgba(212, 175, 55, 0.14)',
            padding: '0.9rem 1rem',
          }}
        >
          {figure}
        </div>

        <h2
          style={{
            fontSize: '1.35rem',
            fontWeight: 800,
            margin: 0,
            letterSpacing: '-0.02em',
            color: C.text,
          }}
        >
          {title}
        </h2>

        <p style={{ fontSize: '0.95rem', lineHeight: 1.6, color: C.muted, margin: 0 }}>{summary}</p>

        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: C.goldDeep,
            letterSpacing: '0.04em',
          }}
        >
          {open ? 'Show less' : 'How we enforce it'}
          <motion.span
            aria-hidden="true"
            animate={{ rotate: open ? 180 : 0 }}
            transition={reduceMotion ? { duration: 0 } : { duration: 0.3, ease: easeOut }}
            style={{ display: 'inline-flex' }}
          >
            <ChevronDown size={15} strokeWidth={2.5} />
          </motion.span>
        </span>
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id={panelId}
            key="detail"
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { height: 0, opacity: 0 }}
            transition={{ duration: 0.32, ease: easeOut }}
            style={{ overflow: 'hidden' }}
          >
            <p
              style={{
                fontSize: '0.92rem',
                lineHeight: 1.65,
                color: C.muted,
                margin: '0 2rem 2.25rem',
                paddingTop: '1.25rem',
                borderTop: `1px solid ${C.border}`,
              }}
            >
              {detail}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};

export default StandardCard;
