import React from 'react';
import { Sparkles } from 'lucide-react';
import {
  GRANT_WORKSPACE_TOKENS as T,
  GRANTS_ACCENT,
  ICON_BRONZE,
} from '../../workspace-v2/grantWorkspaceTokens';
import type { PhilDraftMark } from '../../hooks/philDraftSession';
import styles from './philDrafter.module.css';

/** The accent reaches CSS through one custom property; no hex lives in the styles. */
export const accentVar = { ['--phil-accent' as string]: GRANTS_ACCENT };

export const accentSoft = (pct: number) =>
  `color-mix(in srgb, var(--phil-accent) ${pct}%, transparent)`;

export const buttonStyle = (kind: 'accent' | 'quiet' | 'bare' | 'primary'): React.CSSProperties => {
  if (kind === 'primary') {
    return {
      padding: '8px 16px',
      borderRadius: 6,
      border: `1px solid ${GRANTS_ACCENT}`,
      background: GRANTS_ACCENT,
      color: '#fff',
      fontSize: 12,
      fontWeight: 600,
      fontFamily: T.font,
      cursor: 'pointer',
    };
  }
  return {
    padding: kind === 'accent' ? '8px 16px' : '8px 14px',
    borderRadius: 6,
    border: kind === 'bare' ? 'none' : `1px solid ${kind === 'accent' ? T.gold : T.borderStrong}`,
    background: kind === 'accent' ? T.goldSoft : 'transparent',
    color: kind === 'accent' ? T.gold : kind === 'bare' ? T.muted : T.ink,
    fontSize: 12,
    fontWeight: 600,
    fontFamily: T.font,
    cursor: 'pointer',
  };
};

export const DEFAULT_NARRATIVE_SOURCES: ReadonlyArray<string> = [
  '📄 Form 990 · FY2024',
  '📊 Studio roster · 312 youth',
  '📋 Fall family survey · 94%',
];

/** What Phil is doing right now, in one line, with a spinner while the turn is open. */
export function StatusPill({ text, busy }: { text: string; busy: boolean }) {
  const prefix = busy ? '✨ ' : text.startsWith('✓') ? '' : '✓ ';
  return (
    <div
      data-testid={busy ? 'phil-drafting-indicator' : 'phil-status'}
      role="status"
      className={styles.rise}
      style={{
        ...accentVar,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 7,
        padding: '5px 11px 5px 9px',
        borderRadius: 20,
        fontSize: 12,
        fontWeight: 600,
        fontFamily: T.font,
        color: T.ink,
        background: accentSoft(16),
        border: `1px solid ${accentSoft(22)}`,
        alignSelf: 'flex-end',
      }}
    >
      <Sparkles size={13} aria-hidden style={{ color: ICON_BRONZE }} />
      <span>
        {prefix}
        {text}
      </span>
      {busy && <i className={styles.spinner} aria-hidden />}
    </div>
  );
}

/** One numbered source under the draft; the rail shows the same number on the row. */
export function MarkChip({ mark }: { mark: PhilDraftMark }) {
  return (
    <span
      data-testid="citation-chip"
      title={mark.snippet}
      aria-label={`Source ${mark.n}: ${mark.label}. ${mark.snippet}`}
      style={{
        ...accentVar,
        display: 'inline-flex',
        alignItems: 'center',
        gap: 6,
        padding: '2px 8px 2px 4px',
        borderRadius: 12,
        fontSize: 11,
        fontFamily: T.font,
        color: T.ink,
        background: accentSoft(12),
        border: `1px solid ${accentSoft(22)}`,
        maxWidth: 240,
      }}
    >
      <b
        style={{
          minWidth: 16,
          height: 16,
          borderRadius: 5,
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 10,
          color: GRANTS_ACCENT,
          background: accentSoft(14),
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {mark.n}
      </b>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {mark.label}
      </span>
    </span>
  );
}

export function GroundedCitationsRow({
  marks = [],
  fallbackLabels = DEFAULT_NARRATIVE_SOURCES,
  isUserEdited = false,
}: {
  marks?: readonly PhilDraftMark[];
  fallbackLabels?: readonly string[];
  isUserEdited?: boolean;
}) {
  return (
    <div
      data-testid="phil-citations"
      style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}
    >
      <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: '0.06em', color: T.muted }}>
        GROUNDED IN
      </span>
      {marks.length > 0
        ? marks.map((m) => <MarkChip key={m.n} mark={m} />)
        : fallbackLabels.map((label) => (
            <span
              key={label}
              data-testid="citation-chip"
              style={{
                ...accentVar,
                padding: '2px 8px',
                borderRadius: 12,
                fontSize: 11,
                fontFamily: T.font,
                color: T.ink,
                background: accentSoft(12),
                border: `1px solid ${accentSoft(22)}`,
              }}
            >
              {label}
            </span>
          ))}
      {isUserEdited && (
        <span data-testid="draft-provenance-badge" style={{ fontSize: 11, color: T.muted }}>
          · Edited by you
        </span>
      )}
    </div>
  );
}

export function SectionStepperEyebrow({
  index,
  total,
  wordLimit,
}: {
  index: number;
  total: number;
  wordLimit?: number;
}) {
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <span
        data-testid="section-stepper-eyebrow"
        style={{
          fontSize: '0.68rem',
          fontWeight: 700,
          letterSpacing: '0.1em',
          color: GRANTS_ACCENT,
        }}
      >
        SECTION {index} OF {total}
      </span>
      {wordLimit ? (
        <span data-testid="section-word-limit" style={{ fontSize: '0.76rem', color: T.muted }}>
          {wordLimit} words max
        </span>
      ) : null}
    </div>
  );
}

export function SectionStepperFooter({
  wordCount,
  wordLimit,
  onRegenerate,
  onDiscard,
  onNext,
}: {
  wordCount?: number;
  wordLimit?: number;
  onRegenerate: () => void;
  onDiscard: () => void;
  onNext?: () => void;
}) {
  return (
    <div
      data-testid="section-stepper-footer"
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        flexWrap: 'wrap',
        paddingTop: 14,
        borderTop: `1px solid ${T.borderSubtle}`,
      }}
    >
      {typeof wordCount === 'number' && wordLimit ? (
        <span
          data-testid="section-word-count"
          style={{ fontSize: 12, color: T.muted, marginRight: 'auto' }}
        >
          {wordCount} / {wordLimit} words
        </span>
      ) : null}
      <button
        type="button"
        data-testid="section-regenerate-button"
        style={buttonStyle('quiet')}
        onClick={onRegenerate}
      >
        Regenerate
      </button>
      <button
        type="button"
        data-testid="section-discard-button"
        style={buttonStyle('bare')}
        onClick={onDiscard}
      >
        Discard
      </button>
      <button
        type="button"
        data-testid="section-next-button"
        style={buttonStyle('primary')}
        onClick={() => onNext?.()}
      >
        Next →
      </button>
    </div>
  );
}
