import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
/**
 * PhilSettingsControls — Reusable UI primitives for the Phil settings panel.
 * Extracted to keep PhilSettings.jsx under the max-lines-per-function limit.
 */
import React from 'react';

/** Toggle Switch */
interface ToggleProps {
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}

export const Toggle = ({ checked, onChange, disabled }: ToggleProps) => (
  <button
    onClick={() => !disabled && onChange(!checked)}
    style={{
      width: '40px',
      height: '22px',
      borderRadius: '11px',
      border: 'none',
      background: String(accentGlass(brand.gold).background),
      cursor: disabled ? 'not-allowed' : 'pointer',
      position: 'relative',
      transition: 'background 0.2s',
      opacity: disabled ? 0.5 : 1,
      flexShrink: 0,
    }}
  >
    <div
      style={{
        width: '16px',
        height: '16px',
        borderRadius: '50%',
        background: String(neutralGlass().background),
        position: 'absolute',
        top: '3px',
        left: checked ? '21px' : '3px',
        transition: 'left 0.2s',
        boxShadow: '0 1px 3px rgba(0,0,0,0.15)',
      }}
    />
  </button>
);

/** Segment Picker (radio-like group selection) */
export const SegmentPicker = ({ options, value, onChange }) => (
  <div
    style={{
      display: 'flex',
      gap: '4px',
      background: String(neutralGlass().background),
      borderRadius: '10px',
      padding: '3px',
    }}
  >
    {options.map((opt) => (
      <button
        key={opt.value}
        onClick={() => onChange(opt.value)}
        style={{
          flex: 1,
          padding: '0.35rem 0.5rem',
          borderRadius: '8px',
          border: 'none',
          background: String(neutralGlass().background),
          color: value === opt.value ? '#1a1a1a' : '#999',
          fontSize: '0.7rem',
          fontWeight: value === opt.value ? '700' : '500',
          cursor: 'pointer',
          transition: 'all 0.15s',
          boxShadow: value === opt.value ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
          fontFamily: '"Manrope", sans-serif',
        }}
      >
        {opt.label}
      </button>
    ))}
  </div>
);

/** Temperature/Value Slider */
export const SettingsSlider = ({ value, onChange, min, max, step }) => (
  <div>
    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.3rem' }}>
      <span style={{ fontSize: '0.65rem', color: '#999', fontWeight: '600' }}>&nbsp;</span>
      <span style={{ fontSize: '0.65rem', color: '#D4AF37', fontWeight: '700' }}>{value}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
      style={{
        width: '100%',
        height: '4px',
        appearance: 'none',
        background: String(accentGlass(brand.gold).background),
        borderRadius: '2px',
        outline: 'none',
        cursor: 'pointer',
      }}
    />
    <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.15rem' }}>
      <span style={{ fontSize: '0.55rem', color: '#ccc' }}>Precise</span>
      <span style={{ fontSize: '0.55rem', color: '#ccc' }}>Creative</span>
    </div>
  </div>
);

/** Setting Row with icon, label, description, and children control */
export const SettingRow = ({ icon: Icon, label, description, children }) => (
  <div
    style={{
      display: 'flex',
      alignItems: 'center',
      gap: '0.75rem',
      padding: '0.75rem 0',
      borderBottom: '1px solid rgba(0,0,0,0.04)',
    }}
  >
    <div
      style={{
        width: '32px',
        height: '32px',
        borderRadius: '9px',
        background: 'rgba(212,175,55,0.08)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
      }}
    >
      <Icon size={15} color="#D4AF37" />
    </div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div
        style={{
          fontSize: '0.82rem',
          fontWeight: '700',
          color: 'var(--ml-color-text-primary, #1a1a1a)',
        }}
      >
        {label}
      </div>
      {description && (
        <div style={{ fontSize: '0.65rem', color: '#999', fontWeight: '500', marginTop: '1px' }}>
          {description}
        </div>
      )}
    </div>
    <div style={{ flexShrink: 0 }}>{children}</div>
  </div>
);

/** Section header */
export const SectionHeader = ({ children }) => (
  <div
    style={{
      fontSize: '0.6rem',
      fontWeight: '800',
      color: 'var(--ml-color-text-primary, #bbb)',
      letterSpacing: '0.1em',
      textTransform: 'uppercase',
      padding: '0.75rem 0 0.25rem',
    }}
  >
    {children}
  </div>
);
