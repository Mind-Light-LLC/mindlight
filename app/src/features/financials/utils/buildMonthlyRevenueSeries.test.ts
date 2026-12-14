import { describe, expect, it } from 'vitest';
import { buildMonthlyRevenueSeries } from './buildMonthlyRevenueSeries';

const NOW = new Date('2026-06-15T12:00:00Z');

describe('buildMonthlyRevenueSeries', () => {
  it('returns a zero-filled window of the requested length when there are no transactions', () => {
    const series = buildMonthlyRevenueSeries([], 6, NOW);
    expect(series.values).toHaveLength(6);
    expect(series.labels).toHaveLength(6);
    expect(series.values.every((v) => v === 0)).toBe(true);
    // Oldest first: Jan..Jun for a June reference month.
    expect(series.labels).toEqual(['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN']);
  });

  it('sums positive (inflow) amounts into the matching month and ignores expenses', () => {
    const series = buildMonthlyRevenueSeries(
      [
        { amount: 1000, transaction_date: '2026-06-03' },
        { amount: 250, transaction_date: '2026-06-20' },
        { amount: -800, transaction_date: '2026-06-10' }, // negative = expense, excluded
        { amount: 500, transaction_date: '2026-04-05' },
      ],
      6,
      NOW,
    );
    expect(series.values[series.values.length - 1]).toBe(1250); // June inflows
    expect(series.values[3]).toBe(500); // April
  });

  it('excludes rows whose direction marks them as an expense even with a positive amount', () => {
    const series = buildMonthlyRevenueSeries(
      [{ amount: 900, transaction_date: '2026-06-01', transaction_type: 'expense' }],
      6,
      NOW,
    );
    expect(series.values[series.values.length - 1]).toBe(0);
  });

  it('drops transactions outside the trailing window and rows without a usable date', () => {
    const series = buildMonthlyRevenueSeries(
      [
        { amount: 5000, transaction_date: '2025-01-01' }, // far past, out of window
        { amount: 1200, transaction_date: 'not-a-date' }, // unparseable
        { amount: 300, transaction_date: '2026-05-09' }, // in window
      ],
      6,
      NOW,
    );
    const total = series.values.reduce((a, b) => a + b, 0);
    expect(total).toBe(300);
  });

  it('buckets a DATE string on the 1st into its own month in any timezone (FIN-1)', () => {
    const series = buildMonthlyRevenueSeries(
      [{ amount: 700, transaction_date: '2026-05-01', transaction_type: 'income' }],
      6,
      NOW,
    );
    expect(series.values[4]).toBe(700); // May, not April
    expect(series.values[3]).toBe(0);
  });
});
