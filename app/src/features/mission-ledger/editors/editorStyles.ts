import type React from 'react';

/**
 * Shared inline styles for the Mission Ledger editor surface.
 *
 * House style: dark glass chrome to match `MlGlassPanel` (the read-only view
 * already uses it). Keep tokens centralized here so a future move to CSS
 * modules is a one-file change.
 */

export const editorContainerStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.75rem',
  marginTop: '0.5rem',
};

export const editorLabelStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.06em',
  textTransform: 'uppercase',
  color: 'rgba(212, 175, 55, 0.92)',
  display: 'block',
  marginBottom: '0.25rem',
};

export const editorInputStyle: React.CSSProperties = {
  width: '100%',
  padding: '0.55rem 0.75rem',
  borderRadius: '8px',
  border: '1px solid rgba(245, 240, 225, 0.12)',
  background: 'rgba(20, 18, 12, 0.45)',
  color: 'rgba(245, 240, 225, 0.96)',
  fontSize: '0.92rem',
  fontFamily: 'inherit',
  outline: 'none',
  boxSizing: 'border-box',
};

export const editorTextareaStyle: React.CSSProperties = {
  ...editorInputStyle,
  minHeight: '4.5rem',
  lineHeight: 1.55,
  resize: 'vertical',
};

export const editorButtonRowStyle: React.CSSProperties = {
  display: 'flex',
  gap: '0.5rem',
  justifyContent: 'flex-end',
  marginTop: '0.5rem',
};

export const editorPrimaryButtonStyle: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: '1px solid rgba(212, 175, 55, 0.55)',
  background: 'rgba(212, 175, 55, 0.92)',
  color: '#0a0a0a',
  fontSize: '0.82rem',
  fontWeight: 700,
  cursor: 'pointer',
};

export const editorSecondaryButtonStyle: React.CSSProperties = {
  padding: '0.5rem 1rem',
  borderRadius: '8px',
  border: '1px solid rgba(245, 240, 225, 0.18)',
  background: 'transparent',
  color: 'rgba(225, 220, 205, 0.86)',
  fontSize: '0.82rem',
  fontWeight: 600,
  cursor: 'pointer',
};

export const editorDestructiveButtonStyle: React.CSSProperties = {
  ...editorSecondaryButtonStyle,
  borderColor: 'rgba(220, 80, 80, 0.4)',
  color: 'rgba(245, 200, 200, 0.92)',
};

export const editorDisabledStyle: React.CSSProperties = {
  opacity: 0.55,
  cursor: 'not-allowed',
};

export const editorErrorStyle: React.CSSProperties = {
  fontSize: '0.82rem',
  color: 'rgba(245, 180, 180, 0.95)',
  margin: '0.25rem 0 0 0',
};

export const editorHintStyle: React.CSSProperties = {
  fontSize: '0.78rem',
  color: 'rgba(225, 220, 205, 0.55)',
  margin: 0,
  fontStyle: 'italic',
};
