import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuditabilityActivityScene } from './AuditabilityActivityScene';

describe('AuditabilityActivityScene', () => {
  it('renders live team activity records with avatars, actions, timestamps, and active provenance drawer', () => {
    render(<AuditabilityActivityScene />);

    expect(screen.getByTestId('pillar-visual-auditability')).toBeInTheDocument();
    expect(screen.getByText(/Live audit trail · 0 unverified/i)).toBeInTheDocument();
    expect(screen.getByText('Christina Alvarez')).toBeInTheDocument();
    expect(screen.getByText('Marcus Chen')).toBeInTheDocument();
    expect(screen.getByText('Elena Ortiz')).toBeInTheDocument();
    expect(screen.getByText('Devon Brooks')).toBeInTheDocument();
    expect(screen.getByText('Hannah Morales')).toBeInTheDocument();
    expect(screen.getByTestId('audit-drawer-4812')).toHaveTextContent(
      /Award_MLF_014_Agreement\.pdf/i,
    );
  });

  it('filters by workspace and opens the selected row provenance drawer', () => {
    render(<AuditabilityActivityScene />);

    fireEvent.click(screen.getByRole('tab', { name: 'Finances' }));
    expect(screen.getByText('Marcus Chen')).toBeInTheDocument();
    expect(screen.getByText('Hannah Morales')).toBeInTheDocument();
    expect(screen.queryByText('Elena Ortiz')).not.toBeInTheDocument();
    expect(screen.getByTestId('audit-drawer-4811')).toHaveTextContent(
      /FY2025_Form_990_Signed\.pdf/i,
    );

    fireEvent.click(screen.getByRole('button', { name: /Hannah Morales/i }));
    expect(screen.getByTestId('audit-drawer-4808')).toHaveTextContent(/Plaid_Checking_4419/i);
  });
});
