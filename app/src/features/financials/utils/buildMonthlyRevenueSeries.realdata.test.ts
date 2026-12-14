import { describe, expect, it } from 'vitest';
import { buildMonthlyRevenueSeries } from './buildMonthlyRevenueSeries';

/**
 * Wave 1 real-data repro (FIN-1, second site).
 *
 * Same defect as `src/lib/financial.realdata.test.ts`, on the Overview chart.
 * `txDate` parses the DATE-column string with `new Date(raw)` (UTC midnight)
 * and then buckets it by LOCAL `getFullYear()`/`getMonth()`. West of UTC a row
 * dated the 1st of February is bucketed into January. Prod has a
 * `financial_transactions` row dated exactly on a month boundary
 * (`2026-02-01`, income, temporarily_restricted). The existing
 * `buildMonthlyRevenueSeries.test.ts` uses the 3rd, 5th, 10th and 20th only.
 */
describe('FIN-1: monthly series buckets a 1st-of-month DATE string into the right month', () => {
  it('puts a 2026-02-01 inflow in February, not January', () => {
    const now = new Date(2026, 2, 15, 12, 0, 0); // mid-March, local
    const series = buildMonthlyRevenueSeries(
      [{ amount: 12000, transaction_date: '2026-02-01', transaction_type: 'income' }],
      3,
      now,
    );

    expect(series.labels).toEqual(['JAN', 'FEB', 'MAR']);
    // Fails west of UTC: the row lands in index 0 (JAN).
    expect(series.values).toEqual([0, 12000, 0]);
  });
});
