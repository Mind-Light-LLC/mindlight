import React from 'react';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import { controlInputStyle, controlLabelStyle } from './controlStyles';

/**
 * A whole-number stepper with an editable field, floored at zero. Stepper
 * buttons decrement / increment by `step`; direct typing is allowed; an empty
 * field maps to null. Fully keyboard operable (buttons plus the native number
 * input's own arrow handling).
 */
export interface CountFieldProps {
  value: number | null;
  onChange: (value: number | null) => void;
  label: string;
  id?: string;
  step?: number;
}

function floorZero(value: number): number {
  return value < 0 ? 0 : Math.floor(value);
}

export function CountField({ value, onChange, label, id, step = 1 }: CountFieldProps): JSX.Element {
  const fieldId = id ?? 'count-field';
  const current = value ?? 0;

  const stepTo = (next: number): void => onChange(floorZero(next));

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <label htmlFor={fieldId} style={controlLabelStyle}>
        {label}
      </label>

      <div style={{ display: 'flex', alignItems: 'stretch', gap: '0.5rem' }}>
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          onClick={() => stepTo(current - step)}
          disabled={current <= 0}
          style={STEP_BUTTON_STYLE}
        >
          &minus;
        </button>

        <input
          id={fieldId}
          type="number"
          min={0}
          step={step}
          value={value ?? ''}
          aria-label={label}
          onChange={(event) => {
            const raw = event.target.value;
            if (raw.trim() === '') {
              onChange(null);
              return;
            }
            const parsed = Number.parseInt(raw, 10);
            onChange(Number.isFinite(parsed) ? floorZero(parsed) : null);
          }}
          style={{ ...controlInputStyle, textAlign: 'center' }}
        />

        <button
          type="button"
          aria-label={`Increase ${label}`}
          onClick={() => stepTo(current + step)}
          style={STEP_BUTTON_STYLE}
        >
          +
        </button>
      </div>
    </div>
  );
}

const STEP_BUTTON_STYLE: React.CSSProperties = {
  minWidth: '44px',
  minHeight: '44px',
  borderRadius: '12px',
  border: `1px solid ${C.borderSubtle}`,
  background: 'transparent',
  fontSize: '1.1rem',
  fontWeight: 700,
  color: C.ink,
  cursor: 'pointer',
};
