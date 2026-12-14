import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTERS } from './constants';
import { donorMatchesFilters } from './helpers';

// A fixed clock far from the real date, so a recency window measured against
// Date.now() instead of context.now gives a different answer here.
const NOW = new Date('2020-06-01T00:00:00Z');

const donor = (lastGift: string | null) => ({
  id: lastGift ?? 'none',
  name: 'Test',
  email: 't@example.com',
  totalGiven: 500,
  giftCount: 2,
  firstGift: '2019-01-01',
  lastGift,
  campaigns: [],
  sources: ['stripe'],
  avgGift: 250,
  affinity: { score: 50, tier: 'steady', riskLevel: 'healthy' },
});

const within90Days = { ...DEFAULT_FILTERS, recencyDays: [0, 90] };

describe('donorMatchesFilters recency', () => {
  it('measures days since the last gift against the injected clock', () => {
    const tenDaysBefore = donor('2020-05-22T00:00:00Z');
    expect(donorMatchesFilters(tenDaysBefore, within90Days, { now: NOW })).toBe(true);
  });

  it('excludes a gift older than the window relative to the injected clock', () => {
    const yearBefore = donor('2019-06-01T00:00:00Z');
    expect(donorMatchesFilters(yearBefore, within90Days, { now: NOW })).toBe(false);
  });

  it('treats a donor with no gift as outside any bounded window', () => {
    expect(donorMatchesFilters(donor(null), within90Days, { now: NOW })).toBe(false);
  });
});
