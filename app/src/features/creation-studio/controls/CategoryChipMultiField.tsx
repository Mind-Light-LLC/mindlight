import React from 'react';
import { colors } from '@styles/tokens';
import { CREATION_TOKENS as C } from '@styles/creationStudioTokens';
import { chipBaseStyle, controlLabelStyle } from './controlStyles';
import type { CategoryOption } from './CategoryChipField';

/**
 * Multi-select chips over a caller-supplied taxonomy.
 *
 * The single-select sibling assumes a record has exactly one nature, which most
 * do not: an after-school meals program is food AND youth AND education, and
 * being made to pick one makes the record wrong in whichever direction you
 * chose. Selection is ordered, and the FIRST one is the primary — the caller
 * writes that to the column every existing reader already uses, so nothing
 * downstream has to learn about the rest.
 *
 * Each chip is a real button carrying `aria-pressed`, so selection is keyboard
 * operable and legible to a screen reader. An option may carry its own colour;
 * colour is never the only signal.
 */
export interface CategoryChipMultiFieldProps {
  value: string[];
  // eslint-disable-next-line no-unused-vars
  onChange: (value: string[]) => void;
  options: CategoryOption[];
  label: string;
  hint?: string;
  accent?: string;
}

export function CategoryChipMultiField({
  value,
  onChange,
  options,
  label,
  hint,
  accent = colors.successDark,
}: CategoryChipMultiFieldProps): JSX.Element {
  const toggle = (option: string): void => {
    // Append rather than insert: the first chosen stays primary until it is
    // cleared, so picking a second category never silently re-labels the record.
    onChange(value.includes(option) ? value.filter((v) => v !== option) : [...value, option]);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
      <span style={controlLabelStyle}>{label}</span>
      <div
        role="group"
        aria-label={label}
        style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
      >
        {options.map((option) => {
          const index = value.indexOf(option.value);
          const pressed = index !== -1;
          const tint = option.color ?? accent;
          return (
            <button
              key={option.value}
              type="button"
              aria-pressed={pressed}
              onClick={() => toggle(option.value)}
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
              {index === 0 && value.length > 1 ? (
                <span style={{ ...PRIMARY_MARK_STYLE, color: tint }}> · main</span>
              ) : null}
            </button>
          );
        })}
      </div>
      {hint ? <span style={HINT_STYLE}>{hint}</span> : null}
    </div>
  );
}

/**
 * Only shown once a second category exists, because "main" is meaningless when
 * there is nothing for it to be main among.
 */
const PRIMARY_MARK_STYLE: React.CSSProperties = {
  fontSize: '0.68rem',
  fontWeight: 800,
  opacity: 0.75,
};

const HINT_STYLE: React.CSSProperties = {
  fontSize: '0.72rem',
  color: C.muted,
  lineHeight: 1.45,
};
