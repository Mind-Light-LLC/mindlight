import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SecurityRefusalScene } from './SecurityRefusalScene';

describe('SecurityRefusalScene', () => {
  it('shows Phil refusing unauthorized access to donor and bank data with 0 rows returned', () => {
    render(<SecurityRefusalScene />);

    expect(screen.getByTestId('pillar-visual-security')).toBeInTheDocument();
    expect(screen.getByText(/Private · 0 records shared/i)).toBeInTheDocument();
    expect(screen.getByText('Hannah Morales')).toBeInTheDocument();
    expect(
      screen.getByText(/I can't share donor home addresses or bank balances/i),
    ).toBeInTheDocument();
  });

  it('switches to the Zero-PII beneficiary refusal scenario and runs the safe alternative', () => {
    render(<SecurityRefusalScene />);

    fireEvent.click(screen.getByRole('tab', { name: /Grants → Client Cases/i }));
    expect(screen.getByText('Marcus Chen')).toBeInTheDocument();
    expect(screen.getByText(/Client case files \(private\)/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Use ZIP-code summary' }));
    expect(screen.getByText(/ZIP-code summary attached · 0 names shared/i)).toBeInTheDocument();
  });
});
