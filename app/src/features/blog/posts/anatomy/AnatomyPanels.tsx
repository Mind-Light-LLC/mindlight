/**
 * HTML panels for "Anatomy of an honest answer": the sentence-fates ledger
 * (Figure 2) and the four-outcome status grid. Pure display, no state.
 */
import React from 'react';
import { BLOG, SANS, SERIF } from '../../blogStyles';

type FateVerdict = 'keep' | 'drop' | 'hold';

const FATES: {
  sentence: string;
  note: string | null;
  verdict: FateVerdict;
  verdictLabel: string;
}[] = [
  {
    sentence: '"Your after-school program served 214 students last year."',
    note: '(cites a program record retrieved this turn)',
    verdict: 'keep',
    verdictLabel: 'Kept, with source',
  },
  {
    sentence: '"Similar organizations typically spend 15% on fundraising."',
    note: '(general knowledge, no claim about your data)',
    verdict: 'keep',
    verdictLabel: 'Kept, no citation needed',
  },
  {
    sentence: '"Your Q3 revenue grew 40%."',
    note: '(cites a record that was never actually retrieved)',
    verdict: 'drop',
    verdictLabel: 'Dropped',
  },
  {
    sentence: 'An answer whose factual claims end up with zero surviving sources',
    note: null,
    verdict: 'hold',
    verdictLabel: 'Entire answer held back',
  },
];

const VERDICT_COLORS: Record<FateVerdict, { bg: string; fg: string }> = {
  keep: { bg: BLOG.okSoft, fg: BLOG.ok },
  drop: { bg: BLOG.badSoft, fg: BLOG.bad },
  hold: { bg: BLOG.warnSoft, fg: BLOG.warn },
};

const pillStyle = (verdict: FateVerdict): React.CSSProperties => ({
  fontFamily: SANS,
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  padding: '3px 9px',
  borderRadius: 999,
  whiteSpace: 'nowrap',
  background: VERDICT_COLORS[verdict].bg,
  color: VERDICT_COLORS[verdict].fg,
});

export function SentenceFatesPanel() {
  return (
    <div
      style={{
        border: `1px solid ${BLOG.hair}`,
        borderRadius: 12,
        overflow: 'hidden',
        background: BLOG.card,
      }}
    >
      {FATES.map((fate, index) => (
        <div
          key={fate.sentence}
          style={{
            display: 'flex',
            gap: 14,
            alignItems: 'baseline',
            padding: '14px 16px',
            borderTop: index === 0 ? 'none' : `1px solid ${BLOG.hair}`,
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontFamily: SERIF,
              fontSize: '0.95rem',
              flex: '1 1 300px',
              minWidth: 240,
              color: BLOG.ink,
            }}
          >
            {fate.sentence} {fate.note ? <em style={{ color: BLOG.muted }}>{fate.note}</em> : null}
          </span>
          <span style={pillStyle(fate.verdict)}>{fate.verdictLabel}</span>
        </div>
      ))}
    </div>
  );
}

const STATUSES: { label: string; verdict: FateVerdict; copy: string }[] = [
  {
    label: 'Completed',
    verdict: 'keep',
    copy: 'An answer, with tap-through sources for every claim about your data.',
  },
  {
    label: 'Clarify',
    verdict: 'keep',
    copy: 'Phil needs one more detail from you before he can do it right.',
  },
  {
    label: 'Abstained',
    verdict: 'hold',
    copy: 'Your workspace does not hold the answer yet, with a nudge to add the data.',
  },
  {
    label: 'Held back',
    verdict: 'drop',
    copy: 'Phil drafted something he could not verify, so you never saw it.',
  },
];

export function StatusGridPanel() {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
        gap: 10,
        margin: '1.6em 0',
      }}
    >
      {STATUSES.map((status) => (
        <div
          key={status.label}
          style={{
            background: BLOG.card,
            border: `1px solid ${BLOG.hair}`,
            borderRadius: 10,
            padding: '14px 14px 12px',
          }}
        >
          <span style={pillStyle(status.verdict)}>{status.label}</span>
          <p
            style={{
              fontFamily: SANS,
              fontSize: '0.82rem',
              lineHeight: 1.5,
              color: BLOG.muted,
              margin: '0.6em 0 0',
            }}
          >
            {status.copy}
          </p>
        </div>
      ))}
    </div>
  );
}
