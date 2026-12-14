import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import DonationRow from './DonationRow';

const BASE_DONATION = {
  id: 'd-1',
  amount: 250,
  created_at: '2026-06-01T00:00:00Z',
  status: 'completed',
  donor_name: 'Ada Lovelace',
  donor_email: 'ada@example.org',
  is_recurring: false,
  source: 'stripe',
  program_id: 'prog-1',
};

describe('DonationRow', () => {
  it('renders a completed row with donor, source, and amount', () => {
    render(<DonationRow donation={BASE_DONATION} />);
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument();
    expect(screen.getByText('Stripe Payments')).toBeInTheDocument();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('$250.00')).toBeInTheDocument();
  });

  it('labels non-completed rows with their real status', () => {
    render(<DonationRow donation={{ ...BASE_DONATION, status: 'refunded' }} />);
    expect(screen.getByTestId('donation-status-label')).toHaveTextContent('refunded');
    expect(screen.queryByText('Completed')).not.toBeInTheDocument();
  });

  it('shows the program chip only when a label is provided', () => {
    const { rerender } = render(
      <DonationRow donation={BASE_DONATION} programLabel="Youth Mentorship" />,
    );
    expect(screen.getByTestId('donation-program-chip')).toHaveTextContent('Youth Mentorship');
    rerender(<DonationRow donation={BASE_DONATION} />);
    expect(screen.queryByTestId('donation-program-chip')).not.toBeInTheDocument();
  });

  it('shows Recurring without inventing an interval when none exists', () => {
    render(
      <DonationRow donation={{ ...BASE_DONATION, is_recurring: true, recurring_interval: null }} />,
    );
    expect(screen.getByText(/Recurring/)).toBeInTheDocument();
    expect(screen.queryByText(/\(/)).not.toBeInTheDocument();
  });

  it('invokes row actions for receipt/donor detail and coding rule correction', () => {
    const onSelectGift = vi.fn();
    const onOpenMappings = vi.fn();
    render(
      <DonationRow
        donation={BASE_DONATION}
        programLabel="Youth Mentorship"
        isSelected
        onSelectGift={onSelectGift}
        onOpenMappings={onOpenMappings}
      />,
    );
    screen.getByRole('button', { name: 'Receipt and donor for Ada Lovelace' }).click();
    expect(onSelectGift).toHaveBeenCalledWith(BASE_DONATION);
    screen.getByRole('button', { name: 'Correct coding rule for Ada Lovelace' }).click();
    expect(onOpenMappings).toHaveBeenCalledWith(BASE_DONATION);
  });
});
