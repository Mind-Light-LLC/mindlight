import type { CSSProperties } from 'react';
import { neutralGlass } from '@styles/accentGlass';

export const cardStyle: CSSProperties = {
  background: String(neutralGlass().background),
  border: '1px solid rgba(28, 23, 15, 0.08)',
  borderRadius: '18px',
  padding: '1.15rem',
  boxShadow: '0 8px 28px rgba(0, 0, 0, 0.04)',
};

export const sectionStyle: CSSProperties = {
  display: 'grid',
  gap: '0.55rem',
  padding: '0.75rem',
  borderRadius: '12px',
  border: '1px solid var(--ml-color-border-subtle, rgba(28, 23, 15, 0.08))',
};

export const sectionTitleStyle: CSSProperties = {
  fontSize: '12.5px',
  fontWeight: 700,
  color: 'var(--ml-color-text-primary, #1c170f)',
};

export const hintStyle: CSSProperties = {
  margin: 0,
  fontSize: '12px',
  lineHeight: 1.45,
  color: 'var(--ml-color-text-muted, #6b6560)',
};

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '9px 11px',
  background: String(neutralGlass().background),
  border: '1px solid var(--ml-color-border-subtle, #dddbda)',
  borderRadius: '10px',
  color: 'var(--ml-color-text-primary, #181818)',
  fontSize: '13px',
  outline: 'none',
  boxSizing: 'border-box',
};

export const chipStyle: CSSProperties = {
  padding: '0.4rem 0.7rem',
  borderRadius: '999px',
  border: '1.5px solid var(--ml-color-border-subtle, #dddbda)',
  background: String(neutralGlass().background),
  color: 'var(--ml-color-text-primary, #1c170f)',
  fontSize: '12px',
  cursor: 'pointer',
};

export const badgeStyle: CSSProperties = {
  flexShrink: 0,
  fontSize: '10.5px',
  fontWeight: 700,
  padding: '0.2rem 0.5rem',
  borderRadius: '999px',
  background: 'rgba(139, 108, 47, 0.14)',
  color: 'var(--ml-color-text-primary, #1c170f)',
};

export const ghostActionStyle: CSSProperties = {
  background: 'none',
  border: 'none',
  padding: 0,
  fontSize: '12px',
  fontWeight: 600,
  color: 'var(--ml-color-accent-gold, #8b6c2f)',
  cursor: 'pointer',
};
