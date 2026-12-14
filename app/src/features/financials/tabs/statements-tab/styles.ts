import type { CSSProperties } from 'react';
import { colors } from '@styles/tokens';

export const ACCENT = colors.financialManagementAccent;

export const CARD: CSSProperties = {
  border: '1px solid rgba(0,0,0,0.07)',
  borderRadius: '14px',
  background: 'var(--ml-color-bg-surface, #fff)',
  padding: '1.25rem',
};

export const money = (n: number): string =>
  `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
