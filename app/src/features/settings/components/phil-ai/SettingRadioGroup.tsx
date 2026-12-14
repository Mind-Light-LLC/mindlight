import React from 'react';
import { SETTINGS_THEME as T } from '../../shell';

export type SettingRadioOption = {
  id: string;
  label: string;
  description: string;
};

export type SettingRadioGroupProps = {
  /** Accessible name for the group. The visible label is the section title. */
  label: string;
  options: SettingRadioOption[];
  value: string;
  onChange: (id: string) => void;
};

/**
 * Card-per-option picker.
 *
 * Two things changed. The 220px uppercase label column is gone: every caller
 * now renders inside a `SettingsSection` whose title says the same thing, so
 * the label became a duplicate heading and is kept only as the group's
 * accessible name. And the option cards were `#fff` bordered `rgba(0,0,0,0.08)`
 * with `#1a1a1a` / `#777` text, which is a light theme written in literals;
 * they paint from the surface tokens now, so they follow the canvas into the
 * evening scene instead of staying white under light text.
 *
 * `--ml-color-accent-gold` is the selected border and label. That token is the
 * muted wayfinding gold rather than the `#D4AF37` brand fill this used, which
 * does not hold contrast on warm paper.
 */
export const SettingRadioGroup = ({ label, options, value, onChange }: SettingRadioGroupProps) => (
  <div
    role="radiogroup"
    aria-label={label}
    style={{
      display: 'grid',
      gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
      gap: '0.85rem',
    }}
  >
    {options.map((opt) => {
      const selected = value === opt.id;
      return (
        <button
          key={opt.id}
          type="button"
          role="radio"
          aria-checked={selected}
          onClick={() => onChange(opt.id)}
          style={{
            padding: '1rem',
            borderRadius: 14,
            background: selected ? T.goldSoft : T.surface,
            border: `1px solid ${selected ? T.gold : T.borderSubtle}`,
            textAlign: 'left',
            cursor: 'pointer',
            transition: 'background 160ms ease, border-color 160ms ease',
            display: 'flex',
            flexDirection: 'column',
            gap: '0.4rem',
            fontFamily: T.font,
          }}
        >
          <span
            style={{
              fontWeight: 700,
              fontSize: '0.85rem',
              color: selected ? T.gold : T.ink,
            }}
          >
            {opt.label}
          </span>
          <span style={{ fontSize: '0.72rem', color: T.muted, lineHeight: 1.45 }}>
            {opt.description}
          </span>
        </button>
      );
    })}
  </div>
);
