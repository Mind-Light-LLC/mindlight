import type { ReactNode } from 'react';
import { FINANCIAL_TAB_ACCENT } from '../../theme/financialGlassTheme';

/**
 * What "Can we operate" shows when it can answer nothing.
 *
 * R2's density rule is delete rather than shrink. With no balances AND no
 * expense history, the card's four-row table reads as a dash on every row, and
 * a two-column layout roughly 245px tall at 1364x900 is spent telling the
 * reader we know nothing. This is that sentence, plus the door out of it.
 *
 * `known` alone is not the condition upstream: an org that recorded expenses by
 * hand but has linked no bank has a real burn figure, and that earns the table.
 *
 * No warning icon (2026-09-14). An organisation that has connected nothing is
 * not in a warning state, it is at the start; the sentence says so and the
 * button is the next step. The provenance trigger, when the host passes one,
 * sits with the sentence so "why is there no number" is one click away.
 */
export interface NothingKnownNoteProps {
  /** Opens Settings > Integrations. Omitted when the read itself failed. */
  onConnectBooks?: () => void;
  /** The runway provenance trigger, shown beside the sentence. */
  explain?: ReactNode;
}

export default function NothingKnownNote({ onConnectBooks, explain }: NothingKnownNoteProps) {
  return (
    <div
      role="note"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: '0.75rem',
        fontSize: '0.85rem',
        color: 'var(--ml-color-text-muted)',
      }}
    >
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
        No balances or spending recorded yet, so runway cannot be worked out.
        {explain}
      </span>
      {onConnectBooks ? (
        <button
          type="button"
          onClick={onConnectBooks}
          style={{
            border: 'none',
            borderRadius: '999px',
            padding: '0.45rem 1rem',
            fontSize: '0.78rem',
            fontWeight: 700,
            color: '#fff',
            background: FINANCIAL_TAB_ACCENT,
            cursor: 'pointer',
          }}
        >
          Connect books or bank
        </button>
      ) : null}
    </div>
  );
}
