import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import userEvent from '@testing-library/user-event';
import React from 'react';
import { DonationsTable } from './DonationsTable';
import type { DonationRowDonation } from '../DonationRow';

/** Newest last in the array; the feed opens newest-first, so D060 leads page one. */
const donations: DonationRowDonation[] = Array.from({ length: 60 }, (_, i) => ({
  id: `d${i + 1}`,
  donor_name: `D${String(i + 1).padStart(3, '0')}`,
  amount: 61 - (i + 1),
  created_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString(),
  status: 'completed',
  is_recurring: i % 2 === 0,
  source: 'stripe',
}));

const names = () => screen.getAllByText(/^D\d{3}$/).map((el) => el.textContent);

// The table keeps its active saved view in the URL, so it needs a router.
// `search` lets a test open on a named view exactly as a shared link would.
const renderTable = (rows = donations, search = '') =>
  render(
    <MemoryRouter initialEntries={[`/dashboard/org-1${search}`]}>
      <DonationsTable
        searchQuery=""
        setSearchQuery={vi.fn()}
        filterType="all"
        setFilterType={vi.fn()}
        filteredDonations={rows}
        programLabelMap={{}}
      />
    </MemoryRouter>,
  );

describe('DonationsTable', () => {
  it('pages the feed instead of stopping at fifty', async () => {
    const user = userEvent.setup();
    renderTable();
    expect(names()).toHaveLength(50);
    expect(names()[0]).toBe('D060');
    expect(screen.getByText('Showing 1 to 50 of 60 donations')).toBeInTheDocument();
    expect(screen.queryByText(/Showing 50 of 60/)).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(names()).toHaveLength(10);
    expect(names()[9]).toBe('D001');
  });

  it('sorts by amount from the header and carries aria-sort', async () => {
    const user = userEvent.setup();
    renderTable();
    const header = (label: string) =>
      screen.getAllByRole('columnheader').find((h) => h.textContent?.includes(label));
    expect(header('Date')).toHaveAttribute('aria-sort', 'descending');
    await user.click(screen.getByRole('button', { name: 'Amount' }));
    expect(header('Amount')).toHaveAttribute('aria-sort', 'descending');
    expect(header('Date')).toHaveAttribute('aria-sort', 'none');
    expect(names()[0]).toBe('D001');
    await user.click(screen.getByRole('button', { name: 'Amount' }));
    expect(names()[0]).toBe('D060');
  });

  it('keeps the search and type filter and hides the pager on one page', () => {
    renderTable(donations.slice(0, 3));
    expect(screen.getByPlaceholderText('Search donors...')).toBeInTheDocument();
    expect(screen.getByText('All Types')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  });
});
