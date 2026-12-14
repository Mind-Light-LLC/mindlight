import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { Check, Pencil } from 'lucide-react';
import { u, icon, GOLD, GOLD_DEEP, GREEN, INDIGO } from './philShell';

/**
 * The things Phil makes, drawn small enough for the hero card and legible
 * enough to be believed: a page of the board report, a thank-you letter, and a
 * staged action waiting on a person.
 *
 * Until 2026-09-14 the reports pass ended on a row that SAID "Financial Board
 * Report" and a visitor had to take the product's word for what that was. The
 * hero now shows the page, the letter, and the approval, because the claim the
 * hero makes is that Phil produces things you can open, not sentences about
 * them.
 *
 * Every size resolves through `u()` so the previews scale with the card (see
 * philShell and the sweep in philShell.test.tsx).
 */

const RISE = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0 },
  transition: { duration: 0.35 },
};

const SERIF = '"Fraunces", "Iowan Old Style", Palatino, Georgia, serif';

/** A white page inside the dark glass card. */
const SHEET: React.CSSProperties = {
  marginTop: u(0.5),
  borderRadius: u(0.6),
  background: 'rgba(255, 255, 255, 0.95)',
  color: '#1a1a17',
  padding: `${u(0.7)} ${u(0.8)} ${u(0.75)}`,
  boxShadow: '0 12px 32px rgba(0, 0, 0, 0.35)',
  overflow: 'hidden',
};

const KICKER: React.CSSProperties = {
  fontSize: u(0.55),
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  color: '#8a7a4c',
};

const BARS = [34, 41, 38, 47, 52, 58];

/** Page one of the branded financial board report, with its own chart. */
export function ReportPreview(): JSX.Element {
  return (
    <motion.div {...RISE} style={SHEET} aria-label="Financial board report, page one">
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: u(0.4),
          marginBottom: u(0.45),
        }}
      >
        <span
          aria-hidden
          style={{
            width: u(0.9),
            height: u(0.9),
            borderRadius: u(0.25),
            background: 'linear-gradient(135deg, #059669, #22c55e)',
          }}
        />
        <span style={KICKER}>Bright Harbor Youth Initiative</span>
      </div>
      <div
        style={{
          fontFamily: SERIF,
          fontSize: u(0.95),
          fontWeight: 600,
          letterSpacing: '-0.01em',
          lineHeight: 1.15,
        }}
      >
        Financial Board Report
      </div>
      <div style={{ fontSize: u(0.6), color: '#6b6a64', marginBottom: u(0.5) }}>
        Q3 FY26 · prepared for Thursday&rsquo;s meeting
      </div>
      <svg
        viewBox="0 0 200 60"
        role="img"
        aria-label="Monthly revenue, six months, rising"
        style={{ width: '100%', height: u(3.2), display: 'block' }}
      >
        {BARS.map((h, i) => (
          <rect
            key={h}
            x={8 + i * 32}
            y={60 - h}
            width={20}
            height={h}
            rx={3}
            fill={i === BARS.length - 1 ? GOLD : '#059669'}
            opacity={i === BARS.length - 1 ? 1 : 0.55 + i * 0.08}
          />
        ))}
      </svg>
      <div style={{ marginTop: u(0.45), display: 'flex', flexDirection: 'column', gap: u(0.22) }}>
        {[
          ['Available to operate', '$190,200'],
          ['Runway at current burn', '8.4 months'],
          ['Donor restricted', '$126,400'],
        ].map(([label, value]) => (
          <div
            key={label}
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              gap: u(0.5),
              fontSize: u(0.62),
              fontWeight: 600,
              color: '#3d3a33',
            }}
          >
            <span>{label}</span>
            <span style={{ fontVariantNumeric: 'tabular-nums', color: '#1a1a17' }}>{value}</span>
          </div>
        ))}
      </div>
      <div style={{ ...KICKER, marginTop: u(0.5), color: '#98948a' }}>Page 1 of 6 · branded</div>
    </motion.div>
  );
}

/** One of the donor thank-yous, and the count behind it. */
export function LetterPreview(): JSX.Element {
  return (
    <motion.div {...RISE} style={SHEET} aria-label="Donor thank-you letter, one of twenty-four">
      <div style={{ ...KICKER, marginBottom: u(0.35) }}>Letter 1 of 24</div>
      <div style={{ fontFamily: SERIF, fontSize: u(0.82), fontWeight: 600, marginBottom: u(0.3) }}>
        Dear Mike,
      </div>
      <p style={{ margin: 0, fontSize: u(0.64), lineHeight: 1.5, color: '#3d3a33' }}>
        Your $500 gift on Friday went straight to the food program. Thirty families ate this week
        because of it.
      </p>
      <div
        style={{
          marginTop: u(0.45),
          fontFamily: SERIF,
          fontSize: u(0.7),
          fontStyle: 'italic',
          color: '#1a1a17',
        }}
      >
        With thanks, Christina
      </div>
      <div style={{ ...KICKER, marginTop: u(0.45), color: '#98948a' }}>
        Each letter names the gift and the program it fed
      </div>
    </motion.div>
  );
}

export interface ActionCardProps {
  glyph: React.ReactNode;
  title: string;
  meta: string;
  /** Staged waits on a person; approved shows the receipt. */
  state: 'staged' | 'approved';
  receipt?: string;
}

/** A staged action in the product's own idiom: nothing leaves without a yes. */
export function ActionCard({ glyph, title, meta, state, receipt }: ActionCardProps): JSX.Element {
  const approved = state === 'approved';
  return (
    <motion.div
      {...RISE}
      layout
      style={{
        marginTop: u(0.5),
        borderRadius: u(0.75),
        border: `1px solid ${approved ? 'rgba(34,197,94,0.45)' : 'rgba(255,255,255,0.18)'}`,
        background: approved ? 'rgba(34,197,94,0.1)' : 'rgba(255,255,255,0.08)',
        padding: `${u(0.6)} ${u(0.7)}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: u(0.5) }}>
        <span
          style={{
            width: u(1.6),
            height: u(1.6),
            flexShrink: 0,
            borderRadius: u(0.5),
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: 'rgba(212,175,55,0.12)',
            border: '1px solid rgba(212,175,55,0.28)',
          }}
        >
          {glyph}
        </span>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontSize: u(0.58),
              fontWeight: 800,
              letterSpacing: '0.06em',
              color: approved ? GREEN : 'rgba(255,255,255,0.62)',
            }}
          >
            {approved ? 'APPROVED' : 'STAGED · NEEDS YOUR YES'}
          </div>
          <div style={{ fontSize: u(0.84), fontWeight: 700, color: '#fff' }}>{title}</div>
          <div style={{ fontSize: u(0.68), color: 'rgba(255,255,255,0.72)' }}>{meta}</div>
        </div>
      </div>
      {approved ? (
        <div
          style={{
            marginTop: u(0.5),
            display: 'flex',
            alignItems: 'center',
            gap: u(0.35),
            fontSize: u(0.7),
            fontWeight: 700,
            color: 'rgba(255,255,255,0.9)',
          }}
        >
          <Check strokeWidth={2.6} style={icon(0.8, GREEN)} />
          {receipt}
        </div>
      ) : (
        <div style={{ marginTop: u(0.55), display: 'flex', gap: u(0.4) }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: u(0.3),
              padding: `${u(0.32)} ${u(0.75)}`,
              borderRadius: '999px',
              fontSize: u(0.68),
              fontWeight: 800,
              color: '#fff',
              background: 'rgba(129,140,248,0.28)',
              border: `1px solid ${INDIGO}`,
            }}
          >
            <Check strokeWidth={2.6} style={icon(0.7, '#fff')} />
            Approve
          </span>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: u(0.3),
              padding: `${u(0.32)} ${u(0.75)}`,
              borderRadius: '999px',
              fontSize: u(0.68),
              fontWeight: 700,
              color: 'rgba(255,255,255,0.85)',
              border: '1px solid rgba(255,255,255,0.3)',
            }}
          >
            <Pencil strokeWidth={2.4} style={icon(0.65, GOLD_DEEP)} />
            Edit
          </span>
        </div>
      )}
    </motion.div>
  );
}
