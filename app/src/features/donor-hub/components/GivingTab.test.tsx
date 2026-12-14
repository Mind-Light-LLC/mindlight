import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { DonorDonationRow } from '../types';
import GivingTab from './GivingTab';

const mockDownloadReceipt = vi.fn();
vi.mock('@lib/export/donationReceiptPDF', () => ({
  downloadDonationReceipt: (...args: unknown[]) => mockDownloadReceipt(...args),
}));

const row = (overrides: Partial<DonorDonationRow> = {}): DonorDonationRow =>
  ({
    id: 'aabbccdd-1122-3344-5566-778899aabbcc',
    amount: 100,
    currency: 'usd',
    created_at: '2026-06-01T00:00:00Z',
    received_date: null,
    status: 'completed',
    donor_name: 'Dana Donor',
    donor_email: 'dana@example.org',
    payment_method: 'card',
    stripe_payment_intent_id: 'pi_1',
    deductible_amount: 90,
    is_recurring: false,
    nonprofit_id: 'np-1',
    nonprofits: {
      name: 'River Cleanup Collective',
      logo_url: null,
      ein: '12-3456789',
      mailing_address: '12 River Rd, Sacramento, CA',
    },
    ...overrides,
  }) as DonorDonationRow;

const FIXTURE: DonorDonationRow[] = [
  row(),
  row({ id: 'd-2', status: 'pending', amount: 50, stripe_payment_intent_id: null }),
  row({ id: 'd-3', status: 'refunded', amount: 40 }),
];

describe('GivingTab', () => {
  beforeEach(() => {
    mockDownloadReceipt.mockReset();
  });

  it('renders date, organization name, amount, and real status labels per row', () => {
    render(<GivingTab donations={FIXTURE} donationsLoading={false} completedTotal={100} />);
    expect(screen.getAllByText('River Cleanup Collective')).toHaveLength(3);
    expect(screen.getByText('$100.00')).toBeInTheDocument();
    expect(screen.getByText(/Completed$/)).toBeInTheDocument();
    expect(screen.getByText(/Pending/)).toBeInTheDocument();
    expect(screen.getByText(/Refunded/)).toBeInTheDocument();
    expect(
      screen.getAllByText(new RegExp(new Date('2026-06-01T00:00:00Z').toLocaleDateString())),
    ).not.toHaveLength(0);
  });

  it('shows the completed-only total in the header', () => {
    render(<GivingTab donations={FIXTURE} donationsLoading={false} completedTotal={100} />);
    expect(screen.getByText('Completed total: $100.00')).toBeInTheDocument();
  });

  it('offers the receipt download on completed rows only and passes the toDonorReceipt mapping', () => {
    render(<GivingTab donations={FIXTURE} donationsLoading={false} completedTotal={100} />);

    const receiptButtons = screen.getAllByRole('button', { name: /download receipt/i });
    expect(receiptButtons).toHaveLength(1);

    fireEvent.click(receiptButtons[0]);
    expect(mockDownloadReceipt).toHaveBeenCalledTimes(1);
    const [receipt, donee] = mockDownloadReceipt.mock.calls[0];
    expect(receipt).toMatchObject({
      amount: 100,
      donor_name: 'Dana Donor',
      stripe_payment_id: 'pi_1',
      tax_deductible_amount: 90,
      tax_year: 2026,
      nonprofit_name: 'River Cleanup Collective',
      nonprofit_ein: '12-3456789',
      nonprofit_address: '12 River Rd, Sacramento, CA',
    });
    expect(receipt.receipt_number).toMatch(/^ML-/);
    expect(donee).toEqual({
      id: 'np-1',
      name: 'River Cleanup Collective',
      ein: '12-3456789',
      address: '12 River Rd, Sacramento, CA',
    });
  });

  it('hides the receipt button when the nonprofit join is missing and falls back to a neutral org label', () => {
    render(
      <GivingTab
        donations={[row({ nonprofits: null })]}
        donationsLoading={false}
        completedTotal={100}
      />,
    );
    expect(screen.getByText('Organization')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /download receipt/i })).toBeNull();
  });

  it('marks recurring rows with a status hint only', () => {
    render(
      <GivingTab
        donations={[row({ is_recurring: true })]}
        donationsLoading={false}
        completedTotal={100}
      />,
    );
    expect(screen.getByText(/Recurring/)).toBeInTheDocument();
  });

  it('renders the honest glass empty state on zero rows', () => {
    render(<GivingTab donations={[]} donationsLoading={false} completedTotal={0} />);
    expect(screen.getByText('No donations yet')).toBeInTheDocument();
    expect(screen.getByText('Donations appear here once one completes.')).toBeInTheDocument();
  });

  it('renders a quiet loading line while donations load', () => {
    render(<GivingTab donations={[]} donationsLoading completedTotal={0} />);
    expect(screen.getByText(/Loading donations/)).toBeInTheDocument();
  });
});
