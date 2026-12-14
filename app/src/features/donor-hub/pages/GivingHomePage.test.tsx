import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GivingHomePage from './GivingHomePage';
import type { DonorDonationRow } from '../types';

const thisYear = new Date().getUTCFullYear();

const donation = (overrides: Partial<DonorDonationRow>): DonorDonationRow =>
  ({
    id: `d-${Math.random().toString(36).slice(2)}`,
    status: 'completed',
    amount: 25,
    created_at: `${thisYear}-03-05T00:00:00.000Z`,
    nonprofit_id: 'np-1',
    is_recurring: false,
    nonprofits: null,
  }) as unknown as DonorDonationRow;

describe('GivingHomePage', () => {
  it('renders computed metrics from fixture donations', () => {
    const donations = [
      donation({ amount: 25, nonprofit_id: 'np-1' }),
      donation({ amount: 50, nonprofit_id: 'np-2', is_recurring: true }),
      donation({ amount: 100, nonprofit_id: 'np-1', status: 'pending' }),
    ];

    render(<GivingHomePage donations={donations} donationsLoading={false} />);

    expect(screen.getByRole('heading', { name: /your giving/i })).toBeInTheDocument();
    expect(screen.getByText('$75.00')).toBeInTheDocument();
    expect(screen.getByText('Organizations supported')).toBeInTheDocument();
    expect(screen.getByText('organizations with a recurring gift')).toBeInTheDocument();
    expect(screen.queryByText(/no gifts yet/i)).not.toBeInTheDocument();
  });

  it('shows the honest zero state without fabricated values', () => {
    render(<GivingHomePage donations={[]} donationsLoading={false} />);

    expect(screen.getByText('$0.00')).toBeInTheDocument();
    expect(
      screen.getByText('No gifts yet. Totals appear here after your first completed donation.'),
    ).toBeInTheDocument();
  });

  it('shows a loading line while donations load', () => {
    render(<GivingHomePage donations={[]} donationsLoading />);
    expect(screen.getByText(/loading donations/i)).toBeInTheDocument();
    expect(screen.queryByText('$0.00')).not.toBeInTheDocument();
  });
});
