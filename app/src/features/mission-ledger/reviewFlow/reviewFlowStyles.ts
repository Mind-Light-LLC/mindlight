import type React from 'react';

/**
 * Shared inline styles for the review-flow section components.
 * Keeping these colocated (rather than spinning up a third CSS file)
 * mirrors the convention `MissionLedgerView` already uses. When the
 * mission-ledger feature gets a proper CSS module in Sprint 1.4,
 * these constants move with it.
 */

export const sectionStyle: React.CSSProperties = {
  padding: '1.25rem 1.5rem',
  marginBottom: '1rem',
  display: 'flex',
  flexDirection: 'column',
  gap: '0.85rem',
};

export const sectionHeaderRowStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'baseline',
  justifyContent: 'space-between',
  gap: '0.75rem',
  flexWrap: 'wrap',
};

export const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.72rem',
  fontWeight: 700,
  letterSpacing: '0.08em',
  textTransform: 'uppercase',
  margin: 0,
  color: 'rgba(212, 175, 55, 0.92)',
};

export const sectionTitleStyle: React.CSSProperties = {
  fontSize: '1.1rem',
  fontWeight: 600,
  margin: 0,
  color: 'rgba(245, 240, 225, 0.96)',
};

export const sectionBodyStyle: React.CSSProperties = {
  fontSize: '0.92rem',
  lineHeight: 1.55,
  color: 'rgba(225, 220, 205, 0.86)',
  margin: 0,
};

export const sectionEmptyStyle: React.CSSProperties = {
  fontSize: '0.85rem',
  fontStyle: 'italic',
  color: 'rgba(225, 220, 205, 0.66)',
  margin: 0,
};

export const rowFrameStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: '0.55rem',
  padding: '0.85rem 1rem',
  borderRadius: '0.75rem',
  background: 'rgba(8, 10, 9, 0.32)',
  border: '1px solid rgba(212, 175, 55, 0.12)',
};

export const rowHeaderStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'space-between',
  gap: '0.75rem',
  flexWrap: 'wrap',
};

export const rowMetaStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '0.5rem',
  flexWrap: 'wrap',
};

export const inputStyle: React.CSSProperties = {
  width: '100%',
  background: 'rgba(8, 10, 9, 0.48)',
  border: '1px solid rgba(212, 175, 55, 0.22)',
  borderRadius: '0.55rem',
  padding: '0.55rem 0.75rem',
  color: 'rgba(245, 240, 225, 0.96)',
  fontSize: '0.9rem',
  lineHeight: 1.5,
  fontFamily: 'inherit',
};

export const textareaStyle: React.CSSProperties = {
  ...inputStyle,
  minHeight: '6rem',
  resize: 'vertical',
};

export const discardedRowStyle: React.CSSProperties = {
  opacity: 0.55,
};
