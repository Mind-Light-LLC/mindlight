import { describe, expect, it } from 'vitest';
import { calculateExpenseTotals, calculateRevenueTotals } from './financial';

/**
 * Wave 1 real-data repro (FIN-1).
 *
 * `financial_transactions.transaction_date` is a Postgres DATE column, so
 * PostgREST returns it as a bare calendar string ('2026-02-01'). Prod carries
 * exactly that shape: 7 of 7 rows are day-only strings and one of them falls on
 * the first of a month. `sumTransactionsInRange` parses it with `new Date(str)`,
 * which the ECMAScript spec reads as UTC midnight, then compares it against
 * `startOfMonth` / `startOfYear` built in LOCAL time. West of UTC (this laptop
 * and every US org) UTC midnight on the 1st is still the previous day, so the
 * row silently drops out of "this month" and a January 1st row drops out of
 * YTD. The existing `financial.test.ts` only ever uses mid-month dates.
 *
 * The fixture is the prod shape, not prod values.
 */

type LedgerRow = {
  id: string;
  transaction_type: 'income' | 'expense';
  transaction_date: string;
  amount: number;
  fund_type: string | null;
  status: string;
};

const row = (partial: Partial<LedgerRow> & Pick<LedgerRow, 'transaction_date'>): LedgerRow => ({
  id: 'row',
  transaction_type: 'income',
  amount: 100,
  fund_type: 'unrestricted',
  status: 'approved',
  ...partial,
});

describe('FIN-1: DATE column strings against local-time month windows', () => {
  it('counts a gift dated the 1st of the current month in thisMonth', () => {
    // "now" is mid-month, local time, like the hook's default `new Date()`.
    const now = new Date(2026, 1, 15, 12, 0, 0);
    const rows = [row({ id: 'first-of-month', transaction_date: '2026-02-01', amount: 12000 })];

    const revenue = calculateRevenueTotals(rows as never, now);

    // Fails west of UTC: new Date('2026-02-01') is Jan 31 16:00 PST, which is
    // before the local startOfMonth, so thisMonth reads 0.
    expect(revenue.thisMonth).toBe(12000);
  });

  it('counts an expense dated January 1st in year-to-date', () => {
    const now = new Date(2026, 2, 15, 12, 0, 0);
    const rows = [
      row({
        id: 'jan-first',
        transaction_type: 'expense',
        transaction_date: '2026-01-01',
        amount: 2400,
      }),
    ];

    const expenses = calculateExpenseTotals(rows as never, now);

    expect(expenses.ytd).toBe(2400);
  });
});
