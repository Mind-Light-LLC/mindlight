import React from 'react';
import { radius, typography } from '@styles/tokens';

/**
 * Files pop-out styling. All colors read the theme-aware modal tokens
 * (`[data-files-modal='light'|'dark']` in theme-contract.css) so the window and
 * its glass panels follow the header's day/night toggle. Fallbacks keep the
 * light warm-paper look if the scope is ever absent.
 */

const INK = 'var(--ml-color-text-primary, #1a1a17)';
const MUTED = 'var(--ml-color-text-muted, #6b6a64)';
const BORDER = 'var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))';
const GOLD = 'var(--ml-color-accent-gold, #8b6c2f)';

/**
 * The pop-out canvas that paints over the white Modal panel and themes it.
 * The min-height is what makes Files open as a window rather than shrinking to
 * whatever few rows exist; the Modal caps it at 90vh.
 */
export const filesRootStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  flex: 1,
  // Leaves room for the Modal header inside the 90vh / 960px dialog cap.
  minHeight: 'min(72vh, 820px)',
  background: 'var(--ml-color-bg-app, #fcfcfa)',
  color: INK,
  fontFamily: typography.family,
};

export const leadStyle: React.CSSProperties = {
  margin: 0,
  fontFamily: typography.family,
  fontSize: typography.sm,
  fontWeight: 500,
  color: MUTED,
  lineHeight: typography.loose,
};

export const mutedStyle: React.CSSProperties = {
  fontFamily: typography.family,
  fontSize: typography.sm,
  fontWeight: 500,
  color: MUTED,
};

export const scrollStyle: React.CSSProperties = {
  flex: 1,
  overflowY: 'auto',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.7rem',
};

export const searchStyle: React.CSSProperties = {
  width: '100%',
  boxSizing: 'border-box',
  padding: '0.6rem 0.8rem',
  borderRadius: radius.xl,
  border: `1px solid ${BORDER}`,
  background: 'var(--ml-hub-card, #ffffff)',
  fontFamily: typography.family,
  fontSize: typography.base,
  color: INK,
  outline: 'none',
};

/** Uppercase gold section kicker, matching the memory window. */
export const kickerStyle: React.CSSProperties = {
  margin: 0,
  fontSize: '0.62rem',
  fontWeight: 800,
  letterSpacing: '0.09em',
  textTransform: 'uppercase',
  color: GOLD,
  fontFamily: typography.family,
};

export const disciplineLabelStyle: React.CSSProperties = {
  fontFamily: typography.family,
  fontSize: typography.base,
  fontWeight: 800,
  color: INK,
};

export const folderLabelStyle: React.CSSProperties = {
  fontFamily: typography.family,
  fontSize: '0.62rem',
  fontWeight: 800,
  textTransform: 'uppercase',
  letterSpacing: '0.09em',
  color: MUTED,
};

export const rowStyle: React.CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.5rem 0.65rem',
  borderRadius: radius.lg,
  border: `1px solid ${BORDER}`,
  background: 'var(--ml-hub-card, #ffffff)',
  cursor: 'pointer',
};

export const rowTitleStyle: React.CSSProperties = {
  fontFamily: typography.family,
  fontSize: typography.sm,
  fontWeight: 700,
  color: INK,
  minWidth: 0,
  overflow: 'hidden',
  textOverflow: 'ellipsis',
  whiteSpace: 'nowrap',
};

export const rowMetaStyle: React.CSSProperties = {
  fontFamily: typography.family,
  fontSize: typography.xs,
  color: MUTED,
};

export const iconBtnStyle: React.CSSProperties = {
  display: 'inline-grid',
  placeItems: 'center',
  width: 28,
  height: 28,
  borderRadius: 8,
  border: `1px solid ${BORDER}`,
  background: 'transparent',
  color: MUTED,
  cursor: 'pointer',
};

export const headerBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.35rem',
  padding: '0.45rem 0.8rem',
  borderRadius: radius.pill,
  border: '1px solid var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  background: 'var(--ml-hub-gold-soft, rgba(212, 175, 55, 0.12))',
  color: 'var(--ml-color-accent-gold, #8b6c2f)',
  fontFamily: typography.family,
  fontSize: typography.xs,
  fontWeight: 800,
  cursor: 'pointer',
};

export const toggleBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  width: 34,
  height: 34,
  borderRadius: radius.pill,
  border: '1px solid var(--ml-color-border-subtle, rgba(26, 26, 23, 0.08))',
  background: 'transparent',
  color: 'var(--ml-color-text-muted, #6b6a64)',
  cursor: 'pointer',
};

export function groupOptionBtnStyle(active: boolean): React.CSSProperties {
  return {
    font: 'inherit',
    fontSize: '0.74rem',
    padding: '0.24rem 0.62rem',
    border: 'none',
    cursor: 'pointer',
    background: active ? 'var(--ml-hub-gold-soft, rgba(212,175,55,0.12))' : 'transparent',
    color: active ? GOLD : MUTED,
    fontWeight: active ? 600 : 400,
  };
}
