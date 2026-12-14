import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { GovernanceApprovalScene } from './GovernanceApprovalScene';

describe('GovernanceApprovalScene', () => {
  it('renders the 2-item approval queue with before/after diff and Christina Alvarez as approver', () => {
    render(<GovernanceApprovalScene />);

    expect(screen.getByTestId('pillar-visual-governance')).toBeInTheDocument();
    expect(screen.getByText(/0 signed · 4 awaiting/i)).toBeInTheDocument();
    expect(screen.getByText('CA Youth & Family Grant Submission')).toBeInTheDocument();
    expect(screen.getByText(/Dual-sign-off rule/i)).toBeInTheDocument();
    expect(screen.getByText('Christina Alvarez')).toBeInTheDocument();
  });

  it('switches to the vendor wire approval and supports Hold and Review again', () => {
    render(<GovernanceApprovalScene />);

    fireEvent.click(screen.getByRole('tab', { name: /Food Bank Wire/i }));
    expect(screen.getByText('Valley Food Bank Q4 Vendor Wire')).toBeInTheDocument();
    expect(screen.getByText(/Restricted Class 02/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Hold' }));
    expect(screen.getByText(/Held in draft/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Review again' })).toBeInTheDocument();
  });
});
