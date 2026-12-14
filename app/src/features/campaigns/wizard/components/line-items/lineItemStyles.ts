import type { CSSProperties } from 'react';

export const fieldLabelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.72rem',
  fontWeight: '600',
  color: '#555',
  marginBottom: '0.25rem',
};

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '0.6rem 0.75rem',
  border: '1px solid #e5e7eb',
  borderRadius: '8px',
  fontSize: '0.82rem',
  outline: 'none',
  fontFamily: 'inherit',
};

export const smallInputStyle: CSSProperties = {
  ...inputStyle,
  padding: '0.55rem 0.5rem',
};
