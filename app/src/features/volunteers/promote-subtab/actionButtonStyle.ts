import type { CSSProperties } from 'react';
import { FONT } from './constants';

/**
 * The secondary action button on the signup-page card.
 *
 * One object rather than the same twenty style lines pasted three times, which
 * is what was there when every one of those buttons was inert.
 */
export function actionButtonStyle(active = false): CSSProperties {
  return {
    padding: '0.5rem 1rem',
    background: active ? 'rgba(124,58,237,0.08)' : 'var(--ml-glass-surface-bg, #fff)',
    color: active ? 'var(--ml-accent-volunteers, #7c3aed)' : 'var(--ml-color-text-muted, #555)',
    border: `1px solid ${active ? 'rgba(124,58,237,0.25)' : 'rgba(0,0,0,0.08)'}`,
    borderRadius: '10px',
    fontSize: '0.75rem',
    fontWeight: '700',
    cursor: 'pointer',
    fontFamily: FONT,
    display: 'flex',
    alignItems: 'center',
    gap: '0.35rem',
    transition: 'all 0.15s ease',
    textDecoration: 'none',
  };
}

/** The panel that opens under the buttons (QR, embed snippet). */
export const PANEL_STYLE: CSSProperties = {
  marginTop: '1rem',
  padding: '1rem',
  background: 'rgba(0,0,0,0.02)',
  border: '1px solid rgba(0,0,0,0.06)',
  borderRadius: '12px',
  fontFamily: FONT,
};
