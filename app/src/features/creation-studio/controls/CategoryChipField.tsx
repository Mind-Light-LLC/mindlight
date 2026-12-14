import React from 'react';
import { colors } from '@styles/tokens';
import { chipBaseStyle, controlLabelStyle } from './controlStyles';

/**
 * Single-select chips over a caller-supplied taxonomy. Clicking the selected
 * chip clears it (toggle to null). Each chip is a real button with
 * `aria-pressed`, so selection is keyboard operable and screen-reader legible.
 * The accent is supplied by the caller, never hardcoded.
 *
 * An option may carry its own `color`, in which case the selected chip takes
 * that rather than the workspace accent. Colour is never the only signal: the
 * pressed chip also gains weight and a tint, and `aria-pressed` carries it for
 * anyone who cannot see either.
 */
export interface CategoryOption {
  value: string;
  label: string;
  /**
   * The category's own colour. When set, the selected chip takes it instead of
   * the workspace accent, so Health reads as Health rather than as one more
   * green chip in a row of green chips. Unset falls back to the accent.
   */
  color?: string;
}

export interface CategoryChipFieldProps {
  value: string | null;
  onChange: (value: string | null) => void;
  options: CategoryOption[];
  label: string;
  accent?: string;
}

export function CategoryChipField({
  value,
  onChange,
  options,
  label,
  accent = colors.successDark,
}: CategoryChipFieldProps): JSX.Element {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <span style={controlLabelStyle}>{label}</span>
      <div
        role="group"
        aria-label={label}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {options.map((option) => {
          const pressed = value === option.value;
          const tint = option.color ?? accent;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChange(pressed ? null : option.value)}
              style={
                pressed
                  ? {
                      ...chipBaseStyle,
                      borderColor: tint,
                      color: tint,
                      background: `${tint}14`,
                      fontWeight: 700,
                    }
                  : chipBaseStyle
              }
            >
              {option.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
