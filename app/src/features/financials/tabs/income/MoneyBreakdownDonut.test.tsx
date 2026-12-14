import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import MoneyBreakdownDonut, { type MoneyBreakdownDonutProps } from './MoneyBreakdownDonut';
import type { FinancialCompositionRollup } from '../../utils/aggregateFinancialComposition';

const listVendorsMock = vi.fn();
const listInvoicesMock = vi.fn();
vi.mock('@api', () => ({
  financialsApi: {
    listVendors: (...args: unknown[]) => listVendorsMock(...args),
    listInvoices: (...args: unknown[]) => listInvoicesMock(...args),
  },
}));

const rollup = {
  byProgram: [
    { key: 'p1', label: 'Youth Mentoring', amount: 48200 },
    { key: 'p2', label: 'Clean Water', amount: 36750 },
    { key: 'u', label: 'Unassigned program', amount: 6120 },
  ],
} as unknown as FinancialCompositionRollup;

const renderDonut = (props: Partial<MoneyBreakdownDonutProps> = {}) => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MoneyBreakdownDonut nonprofitId="np-1" rollup={rollup} onOpenSpending={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  listVendorsMock.mockReset().mockResolvedValue({ data: [], error: null });
  listInvoicesMock.mockReset().mockResolvedValue({ data: [], error: null });
});

describe('MoneyBreakdownDonut', () => {
  it('keeps program slices and unassigned attribution, with both vendor reads lazy', () => {
    renderDonut();
    expect(screen.getByText('Money in by program')).toBeInTheDocument();
    expect(screen.getByText('Youth Mentoring')).toBeInTheDocument();
    expect(screen.getByText('Clean Water')).toBeInTheDocument();
    expect(screen.getByText('Unassigned')).toBeInTheDocument();
    expect(screen.getByText('needs tags')).toBeInTheDocument();
    expect(screen.getByText('Review attribution →')).toBeInTheDocument();
    expect(listVendorsMock).not.toHaveBeenCalled();
    expect(listInvoicesMock).not.toHaveBeenCalled();
  });

  it('draws only paid invoice amounts after reading both sources for the workspace', async () => {
    listVendorsMock.mockResolvedValue({
      data: [{ id: 'v1', name: 'Riverside Properties', total_spent: 99_999_999 }],
      error: null,
    });
    listInvoicesMock.mockResolvedValue({
      data: [
        { vendor_id: 'v1', amount: 12_345, status: 'paid' },
        { vendor_id: 'v1', amount: 90_000, status: 'pending' },
      ],
      error: null,
    });
    renderDonut();
    fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

    expect(
      await screen.findByRole('img', { name: /Vendor spend: Riverside Properties 100%/ }),
    ).toBeInTheDocument();
    expect(screen.getByText('Paid invoices')).toBeInTheDocument();
    expect(screen.getAllByText('$123')).toHaveLength(2);
    expect(screen.queryByLabelText('Unverified vendor totals')).not.toBeInTheDocument();
    expect(listVendorsMock).toHaveBeenCalledWith('np-1');
    expect(listInvoicesMock).toHaveBeenCalledWith('np-1');
  });

  it.each([
    [13_447_000, '$134,470.00'],
    [134_470, '$1,344.70'],
  ])('keeps stored %i cents explicitly unverified outside an empty donut', async (stored, usd) => {
    listVendorsMock.mockResolvedValue({
      data: [{ id: 'v1', name: 'Legacy vendor', total_spent: stored }],
      error: null,
    });
    renderDonut();
    fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

    expect(await screen.findByText(/No paid vendor invoices recorded yet/)).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.queryByText('Total spend')).not.toBeInTheDocument();
    const disclosure = screen.getByLabelText('Unverified vendor totals');
    expect(within(disclosure).getByText(`${usd} unverified`)).toBeInTheDocument();
    expect(within(disclosure).getByText(/Excluded from the chart/)).toBeInTheDocument();
  });

  it('keeps invoice loading distinct from confirmed empty spend', async () => {
    listInvoicesMock.mockReturnValue(new Promise(() => {}));
    renderDonut();
    fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

    expect(await screen.findByText('Loading vendor spend…')).toBeInTheDocument();
    expect(screen.queryByText(/No paid vendor invoices/)).not.toBeInTheDocument();
  });

  it.each(['vendors', 'invoices'])(
    'surfaces a %s read failure and supports retry',
    async (source) => {
      const failedRead = source === 'vendors' ? listVendorsMock : listInvoicesMock;
      failedRead.mockResolvedValueOnce({ data: null, error: new Error('read failed') });
      renderDonut();
      fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Could not load vendor spend');
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByText(/No paid vendor invoices/)).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
      expect(await screen.findByText(/No paid vendor invoices recorded yet/)).toBeInTheDocument();
      expect(failedRead).toHaveBeenCalledTimes(2);
    },
  );

  it('asks for a workspace instead of claiming that missing scope is empty spend', () => {
    renderDonut({ nonprofitId: null });
    fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

    expect(screen.getByText('Choose a workspace to see vendor spend.')).toBeInTheDocument();
    expect(listVendorsMock).not.toHaveBeenCalled();
    expect(listInvoicesMock).not.toHaveBeenCalled();
  });

  it.each(['vendors', 'invoices'])(
    'refuses an incomplete %s list instead of a partial total',
    async (source) => {
      listVendorsMock.mockResolvedValue({ data: [{ id: 'v1', name: 'A' }], error: null });
      listInvoicesMock.mockResolvedValue({
        data: [{ vendor_id: 'v1', amount: 12345, status: 'paid' }],
        error: null,
      });
      const incompleteRead = source === 'vendors' ? listVendorsMock : listInvoicesMock;
      incompleteRead.mockResolvedValue({ data: [], error: null, hasMore: true });
      renderDonut();
      fireEvent.click(screen.getByRole('button', { name: 'Vendors' }));

      expect(await screen.findByRole('alert')).toHaveTextContent('list is incomplete');
      expect(screen.queryByRole('img')).not.toBeInTheDocument();
      expect(screen.queryByText(/No paid vendor invoices/)).not.toBeInTheDocument();
    },
  );
});
