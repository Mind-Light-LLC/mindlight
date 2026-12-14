import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import React from 'react';
import type { FinancialTransaction } from '@/types/financials';
import MoneyEventInbox from './MoneyEventInbox';

/**
 * The inbox keeps its active view in the URL now (saved views, 2026-09-02), so
 * it needs a router. `search` lets a test open on a named view exactly as a
 * shared link would.
 */
const renderInbox = (props: Record<string, unknown>, search = '') =>
  render(
    <MemoryRouter initialEntries={[`/dashboard/org-1${search}`]}>
      <MoneyEventInbox {...(props as never)} />
    </MemoryRouter>,
  );

vi.mock('@api', () => ({
  financialsApi: {
    listInvoices: vi.fn().mockResolvedValue({ data: [] }),
    listRecurringExpenses: vi.fn().mockResolvedValue({ data: [] }),
    listPayrollAllocations: vi.fn().mockResolvedValue({ data: [] }),
    listExpenseRequests: vi.fn().mockResolvedValue({ data: [] }),
    deleteTransaction: vi.fn(),
    matchTransaction: vi.fn(),
    updateTransaction: vi.fn(),
  },
  grantsApi: { listApplications: vi.fn().mockResolvedValue({ data: [] }) },
  programsApi: { list: vi.fn().mockResolvedValue({ data: [] }) },
}));

vi.mock('@hooks/useNonprofits', () => ({
  useNonprofit: () => ({ data: null }),
}));

vi.mock('./MoneyEventRow', () => ({
  default: ({ txn }: { txn: FinancialTransaction }) => (
    <div data-testid="money-event-row">
      {txn.description} {txn.amount}
    </div>
  ),
}));

/** Sixty uncoded expenses, every one of which needs attention. */
const rows: FinancialTransaction[] = Array.from({ length: 60 }, (_, i) => ({
  id: `t-${i + 1}`,
  transaction_type: 'expense',
  transaction_date: `2026-${String((i % 12) + 1).padStart(2, '0')}-15`,
  amount: (i + 1) * 10,
  description: `Expense ${String(i + 1).padStart(2, '0')}`,
})) as unknown as FinancialTransaction[];

const rendered = () =>
  screen.getAllByTestId('money-event-row').map((el) => el.textContent?.split(' ')[1]);

describe('MoneyEventInbox', () => {
  it('counts every row that needs attention and pages at fifty', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows });
    // The selector's default limit of 40 no longer hides the count.
    expect(screen.getByRole('button', { name: /^Inbox, 60 rows$/ })).toBeInTheDocument();
    expect(rendered()).toHaveLength(50);
    expect(screen.getByText('Showing 1 to 50 of 60 expenses')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(rendered()).toHaveLength(10);
  });

  it('opens newest-first and sorts by amount from the header, reported through aria-sort', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows });
    expect(screen.getByText(/Charges · newest first/i)).toBeInTheDocument();
    expect(screen.getByText(/Vendors and attribution live on the row/i)).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Date' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Amount' }));
    expect(rendered()[0]).toBe('60');
    expect(screen.getByRole('columnheader', { name: 'Amount' })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
    expect(screen.getByRole('columnheader', { name: 'Date' })).toHaveAttribute('aria-sort', 'none');
    // Program and Fund only label: nothing in the row sorts by them.
    expect(screen.getByRole('columnheader', { name: 'Program' })).not.toHaveAttribute('aria-sort');
  });

  it('returns to the first page when the view changes', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows });
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    fireEvent.click(screen.getByRole('button', { name: /^All activity, 60 rows$/ }));
    expect(screen.getByText('Showing 1 to 50 of 60 expenses')).toBeInTheDocument();
  });
});

describe('MoneyEventInbox saved views are addresses', () => {
  it('opens on the view the link names, not the default', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows }, '?view=all');
    expect(screen.getByRole('button', { name: /^All activity, 60 rows$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByRole('button', { name: /^Inbox, 60 rows$/ })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('says so when the link names a view that no longer exists, instead of quietly substituting', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows }, '?view=a-view-we-deleted');
    expect(screen.getByRole('status').textContent).toMatch(/a-view-we-deleted/);
    // And it still shows something usable rather than an error page.
    expect(screen.getByRole('button', { name: /^Inbox, 60 rows$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('ignores an unrelated query param it does not own', () => {
    renderInbox({ nonprofitId: 'org-1', transactions: rows }, '?tab=financials:spending');
    expect(screen.getByRole('button', { name: /^Inbox, 60 rows$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});
