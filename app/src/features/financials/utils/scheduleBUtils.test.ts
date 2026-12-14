import { describe, it, expect } from 'vitest';
import {
  buildScheduleBWatchlist,
  SCHEDULE_B_DISCLOSE_THRESHOLD,
  SCHEDULE_B_NEAR_THRESHOLD,
} from './scheduleBUtils';

describe('buildScheduleBWatchlist', () => {
  const asOf = new Date('2026-08-06T12:00:00Z');

  it('returns empty watchlist when no countable gifts', () => {
    const result = buildScheduleBWatchlist(
      [{ amount: 6000, status: 'pending', donor_name: 'A', created_at: '2026-03-01' }],
      { asOf },
    );
    expect(result.donors).toHaveLength(0);
    expect(result.discloseCount).toBe(0);
    expect(result.nearCount).toBe(0);
    expect(result.year).toBe(2026);
  });

  it('flags donors at or above the disclosure threshold', () => {
    const result = buildScheduleBWatchlist(
      [
        {
          id: '1',
          amount: 3000,
          status: 'completed',
          donor_name: 'Pat Large',
          donor_email: 'pat@example.com',
          created_at: '2026-01-15T00:00:00Z',
        },
        {
          id: '2',
          amount: 2500,
          status: 'completed',
          donor_name: 'Pat Large',
          donor_email: 'pat@example.com',
          created_at: '2026-06-01T00:00:00Z',
        },
      ],
      { asOf },
    );

    expect(result.discloseThreshold).toBe(SCHEDULE_B_DISCLOSE_THRESHOLD);
    expect(result.donors).toHaveLength(1);
    expect(result.donors[0].band).toBe('disclose');
    expect(result.donors[0].yearTotal).toBe(5500);
    expect(result.donors[0].gifts).toHaveLength(2);
    expect(result.discloseCount).toBe(1);
  });

  it('flags donors in the near band', () => {
    const result = buildScheduleBWatchlist(
      [
        {
          id: '3',
          amount: SCHEDULE_B_NEAR_THRESHOLD,
          status: 'completed',
          donor_name: 'Near Donor',
          created_at: '2026-04-01T00:00:00Z',
        },
      ],
      { asOf },
    );

    expect(result.donors).toHaveLength(1);
    expect(result.donors[0].band).toBe('near');
    expect(result.nearCount).toBe(1);
    expect(result.discloseCount).toBe(0);
  });

  it('ignores gifts from other years', () => {
    const result = buildScheduleBWatchlist(
      [
        {
          amount: 9000,
          status: 'completed',
          donor_name: 'Last Year',
          created_at: '2025-11-01T00:00:00Z',
        },
      ],
      { asOf, year: 2026 },
    );
    expect(result.donors).toHaveLength(0);
    expect(result.excludedGifts).toBe(1);
  });

  it('keeps below-threshold donors off the watchlist', () => {
    const result = buildScheduleBWatchlist(
      [
        {
          amount: 500,
          status: 'completed',
          donor_name: 'Small',
          created_at: '2026-02-01T00:00:00Z',
        },
      ],
      { asOf },
    );
    expect(result.donors).toHaveLength(0);
    expect(result.countedGifts).toBe(1);
  });
});
