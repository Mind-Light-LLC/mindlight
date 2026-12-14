/**
 * The 990 functional-class chooser on a staged `expense_categorize` card.
 *
 * WHY THIS IS A COMPONENT AND NOT THREE MORE BRANCHES IN THE CARD. The staged card
 * already carries the grant-outcome verdict inputs, and the file is at the top of
 * its size band; a second inline input block would push it over. More importantly
 * the two are the same idea, not the same code: a verdict is money the human enters,
 * a class is one of three fixed values, and the closed set is what makes this one
 * safe to render as buttons.
 *
 * WHAT IT IS NOT. It is not a proposal. Phil stages the transaction and stops; the
 * class originates here, from a person, and travels to the Edge as human input. The
 * card refuses to approve until one is chosen, so there is no default that could be
 * mistaken for a recommendation. Guessing a nonprofit's functional split is exactly
 * the kind of plausible-and-wrong the approval spine exists to prevent.
 *
 * Presentational: no I/O, no API, no `any`, no em dashes.
 */

import React from 'react';
import type { PhilFunctionType } from '@api';
import { brand } from '@styles/palette';
import { accentGlass } from '@styles/accentGlass';

/** The closed set, in the order a 990 reads them. */
export const PHIL_FUNCTION_TYPES: readonly PhilFunctionType[] = [
  'program',
  'management',
  'fundraising',
] as const;

/** Plain-language gloss under each choice. No accounting jargon, no advice. */
const CLASS_HINT: Record<PhilFunctionType, string> = {
  program: 'Spent delivering the mission',
  management: 'Running the organization',
  fundraising: 'Raising the next dollar',
};

const GOLD = String(brand.gold);

const fieldLabel: React.CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary, #44403c)',
  marginBottom: '0.2rem',
};

export interface PhilExpenseClassPickerProps {
  /** The class the row already carries, shown so the human sees what changes. */
  currentFunctionType: string | null;
  /** The chosen class, or '' before a choice. Owned by the card. */
  value: PhilFunctionType | '';
  onChange: (next: PhilFunctionType) => void;
  /** False once the card is working or done, so a press cannot race the commit. */
  disabled: boolean;
}

export function PhilExpenseClassPicker({
  currentFunctionType,
  value,
  onChange,
  disabled,
}: PhilExpenseClassPickerProps) {
  return (
    <div style={{ marginTop: '0.7rem' }} data-testid="phil-staged-commit-class-inputs">
      <span style={fieldLabel}>
        Functional class <span style={{ color: 'var(--ml-color-danger-ink, #b45309)' }}>*</span>
      </span>
      {currentFunctionType ? (
        <div
          style={{
            fontSize: '0.72rem',
            color: 'var(--ml-color-text-primary, #6B7280)',
            marginBottom: '0.35rem',
          }}
          data-testid="phil-staged-commit-class-current"
        >
          Currently {currentFunctionType}
        </div>
      ) : null}
      <div style={{ display: 'flex', gap: '0.4rem' }} role="group" aria-label="Functional class">
        {PHIL_FUNCTION_TYPES.map((choice) => {
          const active = value === choice;
          return (
            <button
              key={choice}
              type="button"
              data-testid={`phil-staged-commit-class-${choice}`}
              aria-pressed={active}
              title={CLASS_HINT[choice]}
              disabled={disabled}
              onClick={() => onChange(choice)}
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
                cursor: disabled ? 'not-allowed' : 'pointer',
              }}
            >
              {choice}
            </button>
          );
        })}
      </div>
      <div
        style={{
          marginTop: '0.35rem',
          fontSize: '0.7rem',
          color: 'var(--ml-color-text-primary, #6B7280)',
        }}
      >
        {value ? CLASS_HINT[value] : 'Pick one. Phil does not guess your split.'}
      </div>
    </div>
  );
}

export default PhilExpenseClassPicker;
