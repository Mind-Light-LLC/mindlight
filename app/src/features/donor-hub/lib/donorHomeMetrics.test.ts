import { describe, expect, it } from 'vitest';
import { givenThisYear, organizationsSupported, recurringGiftOrgs } from './donorHomeMetrics';

const NOW = new Date('2026-06-15T12:00:00.000Z');

type MetricRow = {
  status: string | null;
  amount: number;
  created_at: string | null;
  nonprofit_id: string;
  is_recurring: boolean | null;
};

const row = (overrides: Partial<MetricRow>): MetricRow => ({
  status: 'completed',
  amount: 50,
  created_at: '2026-03-01T00:00:00.000Z',
  nonprofit_id: 'np-1',
  is_recurring: false,
  ...overrides,
});

describe('givenThisYear', () => {
  it('sums completed gifts in the current UTC year', () => {
    const rows = [row({ amount: 50 }), row({ amount: 25 })];
    expect(givenThisYear(rows, NOW)).toBe(75);
  });

  it('excludes other years across the UTC year boundary', () => {
    const rows = [
      row({ amount: 10, created_at: '2025-12-31T23:59:59.000Z' }),
      row({ amount: 20, created_at: '2026-01-01T00:00:00.000Z' }),
    ];
    expect(givenThisYear(rows, NOW)).toBe(20);
  });

  it('excludes non-completed rows and null dates', () => {
    const rows = [
      row({ amount: 10, status: 'pending' }),
      row({ amount: 15, status: 'refunded' }),
      row({ amount: 30, created_at: null }),
    ];
    expect(givenThisYear(rows, NOW)).toBe(0);
  });

  it('counts non-numeric amounts as zero', () => {
    const rows = [row({ amount: Number('not-a-number') }), row({ amount: 40 })];
    expect(givenThisYear(rows, NOW)).toBe(40);
  });

  it('returns zero for an empty array', () => {
    expect(givenThisYear([], NOW)).toBe(0);
  });
});

describe('organizationsSupported', () => {
  it('counts distinct organizations with completed gifts', () => {
    const rows = [
      row({ nonprofit_id: 'np-1' }),
      row({ nonprofit_id: 'np-1' }),
      row({ nonprofit_id: 'np-2' }),
      row({ nonprofit_id: 'np-3', status: 'pending' }),
    ];
    expect(organizationsSupported(rows)).toBe(2);
  });

  it('returns zero for an empty array', () => {
    expect(organizationsSupported([])).toBe(0);
  });
});

describe('recurringGiftOrgs', () => {
  it('counts distinct organizations with a completed recurring gift', () => {
    const rows = [
      row({ nonprofit_id: 'np-1', is_recurring: true }),
      row({ nonprofit_id: 'np-1', is_recurring: true }),
      row({ nonprofit_id: 'np-2', is_recurring: false }),
      row({ nonprofit_id: 'np-3', is_recurring: null }),
      row({ nonprofit_id: 'np-4', is_recurring: true, status: 'pending' }),
    ];
    expect(recurringGiftOrgs(rows)).toBe(1);
  });

  it('returns zero for an empty array', () => {
    expect(recurringGiftOrgs([])).toBe(0);
  });
});
