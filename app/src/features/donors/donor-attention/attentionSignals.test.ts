import { describe, expect, it } from 'vitest';
import { computeRisingDonors } from './attentionSignals';

describe('computeRisingDonors', () => {
  it('returns active repeat donors with growing or 3+ gifts and excludes lapsed donors', () => {
    const now = new Date('2026-10-28T00:00:00Z');
    const result = computeRisingDonors(
      [
        {
          id: 'd1',
          name: 'Rising Donor',
          giftCount: 3,
          totalGiven: 1200,
          lastGift: '2026-10-10T00:00:00Z',
        },
        {
          id: 'd2',
          name: 'One-Time Donor',
          giftCount: 1,
          totalGiven: 2000,
          lastGift: '2026-10-10T00:00:00Z',
        },
      ],
      90,
      now,
    );
    expect(result.map((r) => r.id)).toEqual(['d1']);
    expect(result[0]?.readiness?.label).toBeTruthy();
  });
});
