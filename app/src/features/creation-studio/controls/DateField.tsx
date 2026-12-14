import React from 'react';
import DatePicker from '@components/ui/DatePicker';
import { colors } from '@styles/tokens';
import { chipBaseStyle, controlLabelStyle } from './controlStyles';

/**
 * A date control with quick preset chips ("Next month", "This quarter") and
 * the shared calendar. Presets and the calendar both write an ISO `YYYY-MM-DD`
 * string; a Clear chip resets the value to null. The calendar is a button, so
 * there is no place to type a date.
 *
 * `referenceDate` is injectable so preset math is deterministic in tests; it
 * defaults to today.
 */
export interface DatePreset {
  id: string;
  label: string;
  resolve: (reference: Date) => string;
}

export interface DateFieldProps {
  value: string | null;
  onChange: (value: string | null) => void;
  label: string;
  id?: string;
  presets?: DatePreset[];
  referenceDate?: Date;
}

function toIso(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const DEFAULT_DATE_PRESETS: DatePreset[] = [
  {
    id: 'next-month',
    label: 'Next month',
    resolve: (reference) => toIso(new Date(reference.getFullYear(), reference.getMonth() + 1, 1)),
  },
  {
    id: 'this-quarter',
    label: 'This quarter',
    resolve: (reference) => {
      const quarterStartMonth = Math.floor(reference.getMonth() / 3) * 3;
      return toIso(new Date(reference.getFullYear(), quarterStartMonth, 1));
    },
  },
];

export function DateField({
  value,
  onChange,
  label,
  id,
  presets = DEFAULT_DATE_PRESETS,
  referenceDate,
}: DateFieldProps): JSX.Element {
  const fieldId = id ?? 'date-field';
  const reference = referenceDate ?? new Date();

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <label htmlFor={fieldId} style={controlLabelStyle}>
        {label}
      </label>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
        {presets.map((preset) => {
          const presetValue = preset.resolve(reference);
          const pressed = value === presetValue;
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={pressed}
              onClick={() => onChange(pressed ? null : presetValue)}
              style={pressed ? { ...chipBaseStyle, ...PRESSED_STYLE } : chipBaseStyle}
            >
              {preset.label}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={value === null}
          style={chipBaseStyle}
        >
          Clear
        </button>
      </div>

      <DatePicker
        id={fieldId}
        value={value ?? ''}
        aria-label={label}
        onChange={(next) => onChange(next === '' ? null : next)}
      />
    </div>
  );
}

const PRESSED_STYLE: React.CSSProperties = {
  borderColor: colors.successDark,
  color: colors.successDark,
  fontWeight: 700,
};
