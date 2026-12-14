import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import GivingDonationsPage from './GivingDonationsPage';
import type { DonorDonationRow } from '../types';

const completedRow = {
  id: 'd-1',
  status: 'completed',
  amount: 40,
  created_at: '2026-02-01T00:00:00.000Z',
  is_recurring: false,
  nonprofits: { name: 'River Cleanup Fund', logo_url: null, ein: null, mailing_address: null },
} as unknown as DonorDonationRow;

describe('GivingDonationsPage', () => {
  it('renders the reused giving history content', () => {
    render(
      <GivingDonationsPage
        donations={[completedRow]}
        donationsLoading={false}
        completedTotal={40}
      />,
    );
    expect(screen.getByRole('heading', { name: 'Donations' })).toBeInTheDocument();
    expect(screen.getByText('River Cleanup Fund')).toBeInTheDocument();
    expect(screen.getByText(/completed total/i)).toBeInTheDocument();
  });

  it('renders the existing empty state when there are no donations', () => {
    render(<GivingDonationsPage donations={[]} donationsLoading={false} completedTotal={0} />);
    expect(screen.getByText('No donations yet')).toBeInTheDocument();
    expect(screen.getByText('Donations appear here once one completes.')).toBeInTheDocument();
  });
});
