import React from 'react';
import { MessageSquare, Sparkles } from 'lucide-react';

import type { PhilTranscriptRow } from '@api';
import { SETTINGS_THEME as T, SETTINGS_TYPE as TY } from '../../shell';

/**
 * One Phil turn, drawn: the question, the answer, and the provenance strip
 * (time, skill, model, channel).
 *
 * WHY IT IS ITS OWN FILE. Split out of `PhilTranscriptViewer` so neither file
 * approaches the 400-line hard cap in `npm run modularity:gate`. It is
 * presentational and stateless on purpose: it fetches nothing and decides
 * nothing about who may see it.
 *
 * WHAT A READER MUST NOT ASSUME. Rendering this card is not a permission check.
 * Whether these rows exist at all is decided by the RLS policy on
 * `public.phil_turns`; the caller only decides whether to ask. Every colour
 * here reads from SETTINGS_THEME, never a literal: hardcoded hex has
 * repeatedly produced settings surfaces that vanish against the evening canvas.
 */

export interface PhilTranscriptCardProps {
  turn: PhilTranscriptRow;
  /** Rendered time, already localized by the caller so this stays pure. */
  timeLabel: string;
}

const metaChip: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.25rem',
  padding: '0.1rem 0.45rem',
  borderRadius: T.radiusPill,
  background: T.field,
  color: T.muted,
  fontSize: '0.7rem',
  fontWeight: 600,
  whiteSpace: 'nowrap',
};

export const PhilTranscriptCard = ({ turn, timeLabel }: PhilTranscriptCardProps) => (
  <article
    style={{
      background: T.surface,
      border: `1px solid ${T.borderSubtle}`,
      borderRadius: T.radiusGroup,
      padding: '0.9rem 1.05rem',
      display: 'flex',
      flexDirection: 'column',
      gap: '0.6rem',
    }}
  >
    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
      <MessageSquare size={14} style={{ color: T.muted, marginTop: '0.15rem' }} aria-hidden />
      <p style={{ ...TY.label, margin: 0, color: T.ink, whiteSpace: 'pre-wrap' }}>
        {turn.question}
      </p>
    </div>

    <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem' }}>
      <Sparkles size={14} style={{ color: T.gold, marginTop: '0.15rem' }} aria-hidden />
      <p
        style={{
          ...TY.body,
          margin: 0,
          color: T.muted,
          lineHeight: 1.6,
          whiteSpace: 'pre-wrap',
        }}
      >
        {turn.answer}
      </p>
    </div>

    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.4rem',
        borderTop: `1px solid ${T.divider}`,
        paddingTop: '0.55rem',
      }}
    >
      <span style={metaChip}>{timeLabel}</span>
      {turn.skill ? <span style={metaChip}>{turn.skill}</span> : null}
      {turn.model ? <span style={metaChip}>{turn.model}</span> : null}
      {turn.channel ? <span style={metaChip}>{turn.channel}</span> : null}
      {turn.status && turn.status.toLowerCase() !== 'ok' ? (
        <span style={{ ...metaChip, color: T.warning }}>{turn.status}</span>
      ) : null}
    </div>
  </article>
);

export default PhilTranscriptCard;
