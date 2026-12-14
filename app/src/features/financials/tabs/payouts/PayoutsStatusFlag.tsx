/**
 * @module features/financials/tabs/payouts/PayoutsStatusFlag
 *
 * The on/off capability flag and the two shared text styles for the Payouts
 * tab.
 *
 * Extracted from `PayoutsTab.tsx` when that file crossed the 300 effective-line
 * soft target, which is the split the modularity rule asks for rather than a
 * reorganization: these are presentational and carry no payouts logic, so they
 * are the part that leaves without taking any reasoning with it.
 */
import React from 'react';
import { CheckCircle2, MinusCircle } from 'lucide-react';

const flagRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: '0.5rem',
  fontSize: '0.85rem',
  fontWeight: 600,
  color: 'var(--ml-color-text-primary, #333)',
};

/** Small muted note, used under the flags and beside the received rollup. */
export const quietNoteStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  color: 'var(--ml-color-text-muted, #888)',
  margin: 0,
};

export interface PayoutsStatusFlagProps {
  on: boolean;
  label: string;
}

/** One Connect capability, rendered as an explicit On or Off rather than a hint. */
export const StatusFlag = ({ on, label }: PayoutsStatusFlagProps) => (
  <div
    style={flagRowStyle}
    data-testid={`payouts-flag-${label.toLowerCase().replace(/\s+/g, '-')}`}
  >
    {on ? (
      <CheckCircle2 size={16} color="#22c55e" aria-hidden />
    ) : (
      <MinusCircle size={16} color="var(--ml-color-border-subtle, #bbb)" aria-hidden />
    )}
    {label}
    <span style={{ color: on ? '#22c55e' : 'var(--ml-color-text-muted, #888)', fontWeight: 700 }}>
      {on ? 'On' : 'Off'}
    </span>
  </div>
);
