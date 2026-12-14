/**
 * Today's retention must equal the Reports tab's retention, because a
 * fundraiser who reads 61% on one screen and 0% on another two clicks away has
 * no reason to trust either.
 */

import { describe, it, expect } from 'vitest';
import { aggregateDonorGiving, buildRetention } from '../donor-reports';
import { computeTodayRetention, formatRetentionSignal } from './todayRetention';

const gift = (email: string, date: string, amount = 100) => ({
  id: `${email}-${date}`,
  donor_email: email,
  donor_name: email,
  amount,
  received_date: date,
  status: 'completed',
});

describe('computeTodayRetention', () => {
  it('has nothing to report when there are no donations', () => {
    expect(computeTodayRetention([], 2026)).toEqual({ rate: null, year: null });
    expect(computeTodayRetention(null, 2026)).toEqual({ rate: null, year: null });
  });

  it('reports zero percent only when a real cohort actually lapsed', () => {
    // Two donors gave in 2024, neither returned in 2025. That IS 0%.
    const rows = [
      gift('a@x.org', '2024-03-01'),
      gift('b@x.org', '2024-04-01'),
      gift('c@x.org', '2025-05-01'),
    ];
    const { rate, year } = computeTodayRetention(rows, 2026);
    expect(year).toBe(2025);
    expect(rate).toBe(0);
  });

  it('agrees with the Reports tab on the same rows', () => {
    const rows = [
      gift('a@x.org', '2024-03-01'),
      gift('b@x.org', '2024-04-01'),
      gift('a@x.org', '2025-03-01'),
      gift('c@x.org', '2025-06-01'),
    ];
    const today = computeTodayRetention(rows, 2026);

    const { donors } = aggregateDonorGiving(rows);
    const report = buildRetention(donors, 2026);
    const sameYear = report.years.find((y) => y.year === today.year);

    expect(today.rate).toBe(sameYear?.retentionRate);
    // 1 of the 2 donors from 2024 gave again in 2025.
    expect(today.rate).toBe(0.5);
  });

  it('excludes the year still in progress, which can only be a floor', () => {
    const rows = [
      gift('a@x.org', '2024-03-01'),
      gift('a@x.org', '2025-03-01'),
      gift('b@x.org', '2025-04-01'),
      gift('a@x.org', '2026-01-05'),
    ];
    // 2026 is the current year and is partial, so the signal must describe 2025.
    const { year } = computeTodayRetention(rows, 2026);
    expect(year).toBe(2025);
  });

  it('has nothing to report from a single year with no prior to return from', () => {
    const rows = [gift('a@x.org', '2025-03-01'), gift('b@x.org', '2025-04-01')];
    expect(computeTodayRetention(rows, 2025)).toEqual({ rate: null, year: null });
  });
});

describe('formatRetentionSignal', () => {
  it('renders an empty string when unprovable, so the caller drops the signal', () => {
    expect(formatRetentionSignal({ rate: null, year: null })).toBe('');
  });

  it('rounds to a whole percent', () => {
    expect(formatRetentionSignal({ rate: 0.6666, year: 2025 })).toBe('67%');
  });
});
