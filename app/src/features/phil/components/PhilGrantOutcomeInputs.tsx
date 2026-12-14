/**
 * The funder-decision inputs on a staged `grant_outcome` card.
 *
 * Extracted from `PhilStagedCommitCard` on 2026-08-25 when adding the expense class
 * picker pushed that file past the 400-line cap. It is a lift, not a rewrite: the
 * markup, ids, and test ids are unchanged, so the existing card tests still pin it.
 *
 * The governance property lives in the CARD, not here: `inputsReady` refuses to
 * enable Approve until a verdict exists and, when funded, a valid amount. This
 * component only collects. Neither field is ever prefilled from model output, which
 * is the whole reason a funded amount is typed by a person rather than proposed.
 *
 * Presentational: no I/O, no API, no `any`, no em dashes.
 */

import React from 'react';
import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';

const GOLD = String(brand.gold);

const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary, #44403c)',
  marginBottom: '0.2rem',
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  fontSize: '0.82rem',
  padding: '0.4rem 0.5rem',
  borderRadius: 8,
  border: '1px solid rgba(20,18,13,0.14)',
  background: String(neutralGlass().background),
  color: 'var(--ml-color-text-primary, #1c1917)',
};

export interface PhilGrantOutcomeInputsProps {
  verdict: '' | 'funded' | 'declined';
  onVerdictChange: (next: 'funded' | 'declined') => void;
  amount: string;
  onAmountChange: (next: string) => void;
  notes: string;
  onNotesChange: (next: string) => void;
  /** True once the card is working or done, so a press cannot race the commit. */
  locked: boolean;
}

export function PhilGrantOutcomeInputs({
  verdict,
  onVerdictChange,
  amount,
  onAmountChange,
  notes,
  onNotesChange,
  locked,
}: PhilGrantOutcomeInputsProps) {
  return (
    <div style={{ marginTop: '0.7rem' }} data-testid="phil-staged-commit-outcome-inputs">
      <span style={fieldLabel}>
        Funder decision <span style={{ color: 'var(--ml-color-danger-ink, #b45309)' }}>*</span>
      </span>
      <div style={{ display: 'flex', gap: '0.4rem' }} role="group" aria-label="Funder decision">
        {(['funded', 'declined'] as const).map((choice) => {
          const active = verdict === choice;
          return (
            <button
              key={choice}
              type="button"
              data-testid={`phil-staged-commit-verdict-${choice}`}
              aria-pressed={active}
              disabled={locked}
              onClick={() => onVerdictChange(choice)}
              style={{
                flex: 1,
                padding: '0.4rem 0.5rem',
                borderRadius: 8,
                fontSize: '0.78rem',
                fontWeight: 700,
                textTransform: 'capitalize',
                border: active ? `1px solid ${GOLD}` : '1px solid rgba(20,18,13,0.14)',
                background: String(accentGlass(brand.gold).background),
                color: active
                  ? 'var(--ml-color-text-primary, #7c5e00)'
                  : 'var(--ml-color-text-primary, #57534e)',
                cursor: locked ? 'not-allowed' : 'pointer',
              }}
            >
              {choice}
            </button>
          );
        })}
      </div>

      {verdict === 'funded' ? (
        <div style={{ marginTop: '0.5rem' }}>
          <label style={fieldLabel} htmlFor="phil-staged-amount">
            Amount awarded{' '}
            <span
              style={{
                color: 'var(--ml-color-danger-ink, #b45309)',
              }}
            >
              *
            </span>
          </label>
          <input
            id="phil-staged-amount"
            data-testid="phil-staged-commit-amount"
            type="number"
            min={0}
            step="0.01"
            value={amount}
            disabled={locked}
            onChange={(e) => onAmountChange(e.target.value)}
            style={inputStyle}
            placeholder="0.00"
          />
        </div>
      ) : null}

      <div style={{ marginTop: '0.5rem' }}>
        <label style={fieldLabel} htmlFor="phil-staged-notes">
          Notes
        </label>
        <textarea
          id="phil-staged-notes"
          data-testid="phil-staged-commit-notes"
          value={notes}
          rows={2}
          disabled={locked}
          onChange={(e) => onNotesChange(e.target.value)}
          style={{ ...inputStyle, resize: 'vertical' }}
        />
      </div>
    </div>
  );
}

export default PhilGrantOutcomeInputs;
