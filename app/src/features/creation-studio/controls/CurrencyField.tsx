import React from 'react';
import { colors } from '@styles/tokens';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import type { FinancialScale } from '../types';
import { controlHintStyle, controlInputStyle, controlLabelStyle } from './controlStyles';

/**
 * A currency input that pairs an org-scaled snap-point slider with a synced,
 * locale-formatted editable field.
 *
 * - The slider is CONTINUOUS across `0..scale.max`. It used to index into
 *   `scale.snapPoints`, so dragging jumped between a dozen fixed amounts and
 *   there was no way to land on $4,500 by dragging; the snap points survive as
 *   the step size, not as the only reachable values. Arrow keys move one step,
 *   Home / End jump to the ends, and `aria-valuetext` announces the formatted
 *   amount so the control is fully keyboard operable and screen-reader legible.
 * - Typing an exact amount is always honored. A typed value above the scale max
 *   is kept as-is and the slider simply pins to its last snap point; the number
 *   is never clamped.
 * - Currency symbols and locale separators are stripped before parsing; an empty
 *   field maps to null, not zero.
 * - When the scale is not derived from real data the control labels itself
 *   honestly instead of implying the range is an insight.
 *
 * Intl is used here (a control, not a pure contract file) to format the value.
 */
export interface CurrencyFieldProps {
  value: number | null;
  onChange: (value: number | null) => void;
  scale: FinancialScale;
  label: string;
  id?: string;
  currency?: string;
  locale?: string;
}

/**
 * A step fine enough to feel smooth and coarse enough to cross the scale in a
 * reasonable drag: roughly a thousandth of the range, rounded to something a
 * person would recognise as an amount.
 */
function sliderStep(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const rough = max / 1000;
  if (rough <= 1) return 1;
  if (rough <= 5) return 5;
  if (rough <= 10) return 10;
  if (rough <= 50) return 50;
  if (rough <= 100) return 100;
  if (rough <= 500) return 500;
  return 1000;
}

/** A slider needs a number in range; a null or an over-scale value is not one. */
function clampToScale(value: number | null, max: number): number {
  if (value === null || !Number.isFinite(value)) return 0;
  return Math.min(Math.max(value, 0), max);
}

function parseCurrency(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (cleaned.trim() === '' || cleaned === '-' || cleaned === '.') return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

export function CurrencyField({
  value,
  onChange,
  scale,
  label,
  id,
  currency = 'USD',
  locale = 'en-US',
}: CurrencyFieldProps): JSX.Element {
  const fieldId = id ?? 'currency-field';
  const [focused, setFocused] = React.useState(false);
  const [text, setText] = React.useState('');

  const formatter = React.useMemo(
    () => new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: 0 }),
    [locale, currency],
  );

  const formatted = value === null ? '' : formatter.format(value);
  const displayText = focused ? text : formatted;

  // Continuous: the slider now spans real dollars rather than snap indices.
  // The step is derived from the org's own scale so a small org drags in tens
  // and a large one in thousands, and neither has to travel a million pixels.
  const sliderMax = Math.max(scale.max, 0);
  const step = sliderStep(sliderMax);
  const current = clampToScale(value, sliderMax);
  const sliderValueText =
    typeof current === 'number' ? formatter.format(current) : formatter.format(0);

  const commitIndex = (nextAmount: number): void => {
    onChange(Math.min(Math.max(Math.round(nextAmount), 0), sliderMax));
  };

  const handleSliderKey = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      commitIndex(current + step);
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      commitIndex(current - step);
    } else if (event.key === 'Home') {
      event.preventDefault();
      commitIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      commitIndex(sliderMax);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <label htmlFor={fieldId} style={controlLabelStyle}>
        {label}
      </label>

      <input
        type="range"
        role="slider"
        min={0}
        max={sliderMax}
        step={step}
        value={current}
        aria-label={`${label} slider`}
        aria-valuemin={0}
        aria-valuemax={sliderMax}
        aria-valuenow={current}
        aria-valuetext={sliderValueText}
        onChange={(event) => commitIndex(Number.parseFloat(event.target.value))}
        onKeyDown={handleSliderKey}
        style={{ width: '100%', accentColor: colors.successDark }}
      />

      <input
        id={fieldId}
        type="text"
        inputMode="decimal"
        value={displayText}
        placeholder={formatter.format(0)}
        aria-label={label}
        onFocus={() => {
          setFocused(true);
          setText(value === null ? '' : String(value));
        }}
        onBlur={() => setFocused(false)}
        onChange={(event) => {
          setText(event.target.value);
          onChange(parseCurrency(event.target.value));
        }}
        style={controlInputStyle}
      />

      <span style={VALUE_STYLE} data-testid="currency-current-value">
        {value === null ? 'No amount set' : formatted}
      </span>

      {scale.derived ? null : (
        <span style={controlHintStyle} data-testid="currency-default-scale-note">
          Default range until your finances build up.
        </span>
      )}
    </div>
  );
}

const VALUE_STYLE: React.CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: 600,
  color: C.ink,
};
