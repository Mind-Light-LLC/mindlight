import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import React from 'react';

const mockDownloadReceipt = vi.fn();
vi.mock('@lib/export/donationReceiptPDF', () => ({
  downloadDonationReceipt: (...args: unknown[]) => mockDownloadReceipt(...args),
}));

const mockDispatchNav = vi.fn();
vi.mock('@lib/dashboardNavigation', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lib/dashboardNavigation')>();
  return {
    ...actual,
    dispatchDashboardTabNavigation: (...args: unknown[]) => mockDispatchNav(...args),
  };
});

import DonationsSection from './DonationsSection';

const DONATIONS = [
  {
    id: 'd-1',
    amount: 250,
    created_at: '2026-06-01T00:00:00Z',
    status: 'completed',
    donor_name: 'Ada Lovelace',
    donor_email: 'ada@example.org',
    is_recurring: false,
    source: 'stripe',
    program_id: 'prog-1',
  },
];

describe('DonationsSection', () => {
  beforeEach(() => {
    mockDownloadReceipt.mockReset();
    mockDispatchNav.mockReset();
  });

  it('opens gift detail beside arrivals and wires receipt, donor, and mapping actions', async () => {
    const user = userEvent.setup();
    const onOpenMappings = vi.fn();
    render(
      <MemoryRouter>
        <DonationsSection
          donations={DONATIONS}
          programLabels={{ 'prog-1': 'Youth Mentorship' }}
          nonprofit={{ id: 'np-1', name: 'Bay Area Relief', ein: '12-3456789' }}
          onOpenMappings={onOpenMappings}
        />
      </MemoryRouter>,
    );

    expect(screen.queryByRole('region', { name: 'Gift detail' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Receipt and donor for Ada Lovelace' }));
    const detail = screen.getByRole('region', { name: 'Gift detail' });
    expect(detail).toHaveTextContent('$250.00 from Ada Lovelace');
    expect(detail).toHaveTextContent('Coded to Youth Mentorship');

    await user.click(screen.getByRole('button', { name: 'Download receipt' }));
    expect(mockDownloadReceipt).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole('button', { name: 'Open donor' }));
    expect(mockDispatchNav).toHaveBeenCalledWith('donors', 'Open donor');
    await user.click(screen.getByRole('button', { name: 'Change' }));
    expect(onOpenMappings).toHaveBeenCalledWith(DONATIONS[0]);
    await user.click(screen.getByRole('button', { name: 'Close detail' }));
    expect(screen.queryByRole('region', { name: 'Gift detail' })).toBeNull();
  });
});
