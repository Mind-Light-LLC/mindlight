import React, { useContext } from 'react';
import { Loader2 } from 'lucide-react';
import { SettingsRowContext } from '../../shell/SettingsGroup';
import { SETTINGS_THEME as T } from '../../shell/settingsTheme';

export interface SettingsToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  disabled?: boolean;
  loading?: boolean;
}

/**
 * Settings-themed switch on the warm-paper surface. A real `role="switch"`
 * button (not a checkbox) so it is keyboard-operable and announced as a
 * switch, with a solid high-contrast thumb and tactile track.
 */
export function SettingsToggle({
  checked,
  onChange,
  label,
  disabled,
  loading,
}: SettingsToggleProps) {
  const inert = disabled || loading;
  const inRow = useContext(SettingsRowContext);

  return (
    <div
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '0.6rem',
        opacity: disabled ? 0.6 : 1,
        fontFamily: T.font,
      }}
    >
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={inert}
        onClick={() => onChange(!checked)}
        style={{
          position: 'relative',
          width: '44px',
          height: '24px',
          flexShrink: 0,
          backgroundColor: checked ? T.gold : T.borderStrong,
          borderRadius: '999px',
          border: `1px solid ${checked ? T.gold : T.borderSubtle}`,
          padding: 0,
          cursor: inert ? 'not-allowed' : 'pointer',
          transition: 'background-color 0.18s ease, border-color 0.18s ease',
          boxShadow: 'inset 0 1px 2px rgba(0, 0, 0, 0.22)',
        }}
      >
        <span
          aria-hidden
          style={{
            position: 'absolute',
            top: '2px',
            left: checked ? '22px' : '2px',
            width: '18px',
            height: '18px',
            backgroundColor: T.logoPlate,
            borderRadius: '50%',
            transition: 'left 0.18s ease',
            boxShadow: '0 1px 3px rgba(0, 0, 0, 0.32)',
            display: 'block',
          }}
        />
      </button>
      {!inRow && (
        <span style={{ fontSize: '0.85rem', fontWeight: 600, color: T.ink }}>{label}</span>
      )}
      {loading ? <Loader2 size={14} className="spin" style={{ color: T.gold }} /> : null}
    </div>
  );
}
