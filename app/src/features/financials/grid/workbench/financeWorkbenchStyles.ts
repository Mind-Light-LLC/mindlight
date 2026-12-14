/**
 * Scene-safe inline styles for Finances card workbenches using semantic
 * `--ml-color-*` CSS variables, `@styles/tokens`, and Finance green (`#22c55e`)
 * so Morning and Evening themes pass contrast checks with zero CSS file edits.
 */
import type { CSSProperties } from 'react';
import { line, radius, tint, typography, workspaceAccent } from '@styles/tokens';

const FINANCE_GREEN = workspaceAccent.financials;

export const workbenchCardStyle: CSSProperties = {
  border: `1px solid var(--ml-color-border-subtle, ${line.base})`,
  borderRadius: radius.lg,
  background: 'var(--ml-color-bg-surface)',
  padding: '14px 16px',
  display: 'flex',
  flexDirection: 'column',
  gap: '12px',
  marginBottom: '12px',
  fontFamily: typography.family,
};

export const workbenchHeaderRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'flex-start',
  justifyContent: 'space-between',
  gap: '12px',
  flexWrap: 'wrap',
};

export const workbenchEyebrowStyle: CSSProperties = {
  display: 'inline-block',
  fontSize: '11px',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: `color-mix(in srgb, ${FINANCE_GREEN} 72%, var(--ml-color-text-primary))`,
};

export const workbenchTitleStyle: CSSProperties = {
  margin: '2px 0 0',
  fontSize: '15px',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary)',
  lineHeight: 1.3,
};

export const workbenchSubStyle: CSSProperties = {
  margin: '2px 0 0',
  fontSize: '12.5px',
  color: 'var(--ml-color-text-muted)',
  lineHeight: 1.45,
};

export const segmentedGroupStyle: CSSProperties = {
  display: 'inline-flex',
  flexWrap: 'wrap',
  gap: '6px',
  alignItems: 'center',
};

export function segmentedPillStyle(active: boolean): CSSProperties {
  return {
    minHeight: '30px',
    padding: '4px 10px',
    borderRadius: '9999px',
    fontSize: '12px',
    fontWeight: active ? 700 : 600,
    cursor: 'pointer',
    border: active
      ? `1px solid ${FINANCE_GREEN}`
      : `1px solid var(--ml-color-border-subtle, ${line.base})`,
    background: active
      ? `color-mix(in srgb, ${FINANCE_GREEN} 16%, var(--ml-color-bg-surface))`
      : 'transparent',
    color: 'var(--ml-color-text-primary)',
    transition: 'background 120ms ease, border-color 120ms ease',
  };
}

export const primaryGreenBtnStyle: CSSProperties = {
  minHeight: '34px',
  padding: '6px 12px',
  borderRadius: '9999px',
  border: `1px solid ${FINANCE_GREEN}`,
  background: FINANCE_GREEN,
  color: '#052e16',
  fontSize: '12px',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
};

export const secondaryActionBtnStyle: CSSProperties = {
  minHeight: '34px',
  padding: '6px 12px',
  borderRadius: '9999px',
  border: `1px solid var(--ml-color-border-strong, ${line.base})`,
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '12px',
  fontWeight: 600,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
};

export const portalActionBtnStyle: CSSProperties = {
  minHeight: '34px',
  padding: '6px 12px',
  borderRadius: '9999px',
  border: `1px solid color-mix(in srgb, ${FINANCE_GREEN} 55%, var(--ml-color-border-subtle, ${line.base}))`,
  background: `color-mix(in srgb, ${FINANCE_GREEN} 12%, var(--ml-color-bg-surface))`,
  color: 'var(--ml-color-text-primary)',
  fontSize: '12px',
  fontWeight: 700,
  cursor: 'pointer',
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  whiteSpace: 'nowrap',
};

export const receiptBannerStyle: CSSProperties = {
  padding: '8px 12px',
  borderRadius: radius.base,
  border: `1px solid color-mix(in srgb, ${FINANCE_GREEN} 45%, transparent)`,
  background: tint(FINANCE_GREEN, 0.1),
  color: 'var(--ml-color-text-primary)',
  fontSize: '12.5px',
  fontWeight: 600,
  lineHeight: 1.4,
};

export const workbenchRowStyle: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '10px',
  flexWrap: 'wrap',
  padding: '10px 12px',
  borderRadius: radius.base,
  border: `1px solid var(--ml-color-border-subtle, ${line.faint})`,
  background: 'color-mix(in srgb, var(--ml-color-text-primary) 3%, var(--ml-color-bg-surface))',
};

export const statGridStyle: CSSProperties = {
  display: 'grid',
  gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
  gap: '8px',
};

export const statTileStyle: CSSProperties = {
  padding: '10px 12px',
  borderRadius: radius.base,
  border: `1px solid var(--ml-color-border-subtle, ${line.faint})`,
  background: 'color-mix(in srgb, var(--ml-color-text-primary) 3%, var(--ml-color-bg-surface))',
  display: 'flex',
  flexDirection: 'column',
  gap: '2px',
};

export const inputFieldStyle: CSSProperties = {
  minHeight: '34px',
  padding: '6px 10px',
  borderRadius: radius.base,
  border: `1px solid var(--ml-color-border-strong, ${line.base})`,
  background: 'var(--ml-color-bg-surface)',
  color: 'var(--ml-color-text-primary)',
  fontSize: '12.5px',
  width: '100%',
};
