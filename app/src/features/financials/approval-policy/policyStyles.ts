import type { CSSProperties } from 'react';

export const policyStyles: Record<'stack' | 'input' | 'button' | 'receipt', CSSProperties> = {
  stack: { display: 'grid', gap: '1rem', minWidth: 0, color: 'var(--ml-color-text-primary)' },
  input: {
    display: 'block',
    width: '100%',
    boxSizing: 'border-box',
    minHeight: 44,
    marginTop: '0.35rem',
    padding: '0.65rem',
    borderRadius: 8,
    font: 'inherit',
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-elev-1)',
    color: 'inherit',
  },
  button: {
    minHeight: 44,
    padding: '0.65rem 1rem',
    borderRadius: 10,
    font: 'inherit',
    fontWeight: 600,
    border: '1px solid var(--ml-color-border-subtle)',
    background: 'var(--ml-elev-2)',
    color: 'inherit',
  },
  receipt: {
    margin: 0,
    padding: '0.85rem',
    borderRadius: 10,
    background: 'var(--ml-elev-2)',
    border: '1px solid var(--ml-color-border-subtle)',
  },
};
