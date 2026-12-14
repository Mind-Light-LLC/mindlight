import React from 'react';
import SettingSwitch from '@components/ui/SettingSwitch';
import { SETTINGS_THEME as T } from '../../shell';

export type SettingToggleProps = {
  label: string;
  description: string;
  checked: boolean;
  onChange: (next: boolean) => void;
};

/**
 * Labelled switch row.
 *
 * The fill and hairline were `rgba(0,0,0,0.02)` / `rgba(0,0,0,0.05)`: black at
 * low alpha, which is a nudge DARKER than white paper and invisible against a
 * dark canvas, so these rows vanished in the evening scene. They read from the
 * surface tokens now. The switch track keeps the brand gold when on (it is an
 * indicator, not a text surface) but takes its off-state from
 * `--ml-color-border-strong` so it stays visible in both scenes.
 */
export const SettingToggle = ({ label, description, checked, onChange }: SettingToggleProps) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      gap: '1rem',
      padding: '1rem',
      background: T.surface,
      borderRadius: 14,
      border: `1px solid ${T.borderSubtle}`,
      fontFamily: T.font,
    }}
  >
    <div style={{ flex: 1, minWidth: 0 }}>
      <div
        style={{
          fontWeight: 700,
          fontSize: '0.88rem',
          color: T.ink,
          marginBottom: '0.25rem',
        }}
      >
        {label}
      </div>
      <div style={{ fontSize: '0.74rem', color: T.muted, lineHeight: 1.45 }}>{description}</div>
    </div>
    <SettingSwitch
      checked={checked}
      onChange={onChange}
      activeColor={T.gold}
      inactiveColor={T.borderStrong}
      ariaLabel={label}
    />
  </div>
);
