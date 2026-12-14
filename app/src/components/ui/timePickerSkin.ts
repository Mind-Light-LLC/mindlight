import type { CSSProperties } from 'react';

/**
 * Scene tokens, same treatment as DatePicker. The literals are light-scene
 * fallbacks so a surface that never opts into the token set looks as it did.
 */
export const TIME_PICKER_SKIN = {
  trigger: 'var(--ml-color-bg-surface, #f8f8f8)',
  triggerDisabled: 'var(--ml-color-bg-surface, #f3f3f3)',
  calendar: 'var(--ml-color-surface-card, #fff)',
  border: 'var(--ml-color-border-subtle, #e8e8e8)',
  borderStrong: 'var(--ml-color-border-strong, rgba(0,0,0,0.06))',
  text: 'var(--ml-color-text-primary, #1a1a1a)',
  muted: 'var(--ml-color-text-muted, #666)',
  faint: 'var(--ml-color-text-muted, #aaa)',
  gold: 'var(--ml-color-accent-gold, #D4AF37)',
  goldSoft: 'var(--ml-color-accent-gold-soft, rgba(212,175,55,0.1))',
  hover: 'var(--ml-color-accent-gold-soft, rgba(212,175,55,0.08))',
  shadow: 'var(--ml-shadow-soft, 0 16px 48px rgba(0,0,0,0.12))',
} as const;

export const TIME_SPINNER_COL: CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  alignItems: 'center',
  gap: '0.25rem',
};

export const TIME_SPIN_BTN: CSSProperties = {
  width: '32px',
  height: '28px',
  borderRadius: '8px',
  border: `1px solid ${TIME_PICKER_SKIN.borderStrong}`,
  background: TIME_PICKER_SKIN.trigger,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  cursor: 'pointer',
  color: TIME_PICKER_SKIN.muted,
  transition: 'all 0.15s ease',
};

export const TIME_VALUE_DISPLAY: CSSProperties = {
  fontSize: '1.5rem',
  fontWeight: 800,
  color: TIME_PICKER_SKIN.text,
  fontFamily: '"Inter", sans-serif',
  width: '50px',
  textAlign: 'center',
  userSelect: 'none',
};

export const TIME_QUICK_PICKS: {
  label: string;
  hour: number;
  min: number;
  period: 'AM' | 'PM';
}[] = [
  { label: '8 AM', hour: 8, min: 0, period: 'AM' },
  { label: '9 AM', hour: 9, min: 0, period: 'AM' },
  { label: '12 PM', hour: 12, min: 0, period: 'PM' },
  { label: '3 PM', hour: 3, min: 0, period: 'PM' },
  { label: '5 PM', hour: 5, min: 0, period: 'PM' },
  { label: '6 PM', hour: 6, min: 0, period: 'PM' },
  { label: '7 PM', hour: 7, min: 0, period: 'PM' },
  { label: '9 PM', hour: 9, min: 0, period: 'PM' },
];
