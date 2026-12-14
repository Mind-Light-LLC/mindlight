import type { CSSProperties } from 'react';

export const formatTime = (iso: string | undefined) => {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

export const iconBtnStyle: CSSProperties = {
  background: 'rgba(0,0,0,0.04)',
  border: 'none',
  borderRadius: 8,
  padding: '0.25rem 0.4rem',
  cursor: 'pointer',
  fontSize: '0.85rem',
};

export const actionBtnStyle = (bg: string, color: string): CSSProperties => ({
  background: bg,
  color,
  border: 'none',
  borderRadius: 8,
  padding: '0.35rem 0.75rem',
  fontWeight: 700,
  fontSize: '0.75rem',
  cursor: 'pointer',
});

/**
 * An attachment chip. Its ground is a translucent wash, which COMPOSES over
 * whatever it lands on rather than covering it, so the chip is dark in the
 * evening scene and the ink has to follow the theme with it. A hardcoded
 * #1a1a1a here read at 1.2:1 against the evening ground.
 */
export const fileLinkStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.5rem',
  padding: '0.5rem 0.75rem',
  background: 'var(--ml-color-border-subtle, rgba(0,0,0,0.03))',
  borderRadius: 12,
  textDecoration: 'none',
  color: 'var(--ml-color-text-primary, #1a1a1a)',
  fontSize: '0.75rem',
  fontWeight: 700,
};
