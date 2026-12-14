import type { CSSProperties } from 'react';

/**
 * Settings-surface tokens for the Developers panel. They read the same `--ml-*`
 * variables the Settings shell overrides, with the same light fallbacks.
 */
export const DEV_THEME = {
  font: '"Manrope", sans-serif',
  ink: 'var(--ml-color-text-primary, #09090b)',
  muted: 'var(--ml-color-text-muted, #52525b)',
  surface: 'var(--ml-color-bg-surface, #f4f4f5)',
  card: 'var(--ml-color-surface-card, #ffffff)',
  field: 'var(--ml-color-surface-muted, #f8f9fa)',
  border: 'var(--ml-color-border-subtle, rgba(15, 23, 42, 0.09))',
  borderStrong: 'var(--ml-color-border-strong, rgba(15, 23, 42, 0.16))',
  accent: 'var(--ml-color-accent-gold, #18181b)',
  accentInk: 'var(--ml-glass-button-gold-ink, #fafafa)',
  success: 'var(--ml-color-success, #3a7d44)',
  warning: 'var(--ml-color-warning, #b7791f)',
  danger: 'var(--ml-color-danger, #c0392b)',
} as const;

export const API_DOCS_URL = 'https://api.mindlight.studio';
export const UPGRADE_PATH = '/billing';

export const buttonStyle: CSSProperties = {
  padding: '0.4rem 0.7rem',
  borderRadius: 10,
  border: `1px solid ${DEV_THEME.borderStrong}`,
  background: DEV_THEME.card,
  color: DEV_THEME.ink,
  fontSize: '0.74rem',
  fontWeight: 700,
  fontFamily: DEV_THEME.font,
  cursor: 'pointer',
};

export const primaryButtonStyle: CSSProperties = {
  ...buttonStyle,
  background: DEV_THEME.accent,
  borderColor: DEV_THEME.accent,
  color: DEV_THEME.accentInk,
};

export const fieldStyle: CSSProperties = {
  padding: '0.45rem 0.6rem',
  borderRadius: 10,
  border: `1px solid ${DEV_THEME.borderStrong}`,
  background: DEV_THEME.field,
  color: DEV_THEME.ink,
  fontSize: '0.78rem',
  fontFamily: DEV_THEME.font,
};

export const mutedText: CSSProperties = {
  margin: 0,
  fontSize: '0.76rem',
  lineHeight: 1.5,
  color: DEV_THEME.muted,
};

export const cellStyle: CSSProperties = {
  padding: '0.45rem 0.5rem',
  borderBottom: `1px solid ${DEV_THEME.border}`,
  textAlign: 'left',
  verticalAlign: 'top',
  fontSize: '0.74rem',
  color: DEV_THEME.ink,
};

export const headCellStyle: CSSProperties = {
  ...cellStyle,
  fontSize: '0.68rem',
  fontWeight: 700,
  color: DEV_THEME.muted,
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

export function pillStyle(tone: 'ok' | 'warn' | 'bad' | 'neutral'): CSSProperties {
  const color =
    tone === 'ok'
      ? DEV_THEME.success
      : tone === 'warn'
        ? DEV_THEME.warning
        : tone === 'bad'
          ? DEV_THEME.danger
          : DEV_THEME.muted;
  return {
    display: 'inline-block',
    padding: '0.1rem 0.45rem',
    borderRadius: 999,
    border: `1px solid ${color}`,
    color,
    fontSize: '0.68rem',
    fontWeight: 700,
    whiteSpace: 'nowrap',
  };
}
