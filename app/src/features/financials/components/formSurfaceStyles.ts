import type { CSSProperties } from 'react';

/**
 * Shared form-field styles for financials "section" surfaces
 * (recurring expenses, expense requests, event revenue, ...).
 * Consolidated from the previously duplicated inline definitions in
 * RentFacilitiesSection, ExpenseRequestsSection, and EventsEarnedSection.
 */

export const labelStyle: CSSProperties = {
  display: 'block',
  fontSize: '0.75rem',
  fontWeight: '700',
  color: '#888',
  marginBottom: '0.4rem',
  textTransform: 'uppercase',
  letterSpacing: '0.04em',
};

export const inputStyle: CSSProperties = {
  width: '100%',
  padding: '0.65rem 0.9rem',
  borderRadius: '12px',
  border: '1.5px solid rgba(0,0,0,0.08)',
  background: '#f8f8f6',
  fontSize: '0.88rem',
  fontWeight: '500',
  color: '#1a1a1a',
  outline: 'none',
  fontFamily: 'inherit',
  boxSizing: 'border-box',
};
