import { describe, expect, it } from 'vitest';

import type { DonorSegment } from '@api';
import type { AttentionBuckets } from '../donor-attention/attentionSignals';
import { donorsForAudience, type MailerAudience } from './useMailerData';

// Same pinned clock and July-June setup as the fiscal repro, so the mailer
// path is held to the same fiscal-year standard as the chips and builder paths.
const NOW = new Date('2026-09-15T00:00:00Z');
const JULY = 7;

const donor = (id: string, lastGift: string | null) => ({
  id,
  name: id,
  email: `${id}@x.org`,
  totalGiven: 500,
  giftCount: 2,
  lastGift,
  sources: ['stripe'],
  campaigns: [],
});

const gaveThisYear = donor('cur', '2026-08-01'); // FY2027 -> current
const gaveLastYear = donor('last', '2026-05-01'); // FY2026 -> lapsed_last_year (LYBUNT)
const gaveLongAgo = donor('old', '2021-03-01'); // FY2021 -> lapsed_earlier
const neverGave = donor('none', null);
const allDonors = [gaveThisYear, gaveLastYear, gaveLongAgo, neverGave];

const emptyBuckets: AttentionBuckets = { thankYous: [], lapsing: [], newDonors: [] };

/** Build a DonorSegment row with the persisted `{ filters, count }` wrapper. */
function segmentWith(filters: Record<string, unknown>): DonorSegment {
  return {
    id: 'seg-1',
    nonprofit_id: 'np',
    name: 'LYBUNT',
    definition: { filters, count: 1 },
    created_by: null,
    created_at: '',
    updated_at: '',
  };
}

const segmentAudience = (segment: DonorSegment): MailerAudience => ({
  type: 'segment',
  segment,
});

describe('donorsForAudience — saved-segment audience reads definition.filters', () => {
  it('applies the criteria from definition.filters, not the {filters, count} wrapper', () => {
    // Before the fix the whole `definition` ({ filters, count }) was handed to
    // the matcher, so no recognized filter key was read and every donor matched.
    const matched = donorsForAudience(
      segmentAudience(segmentWith({ givingRecency: 'lybunt' })),
      allDonors,
      emptyBuckets,
      { now: NOW, fiscalYearStartMonth: JULY },
    );
    expect(matched).toEqual([gaveLastYear]);
  });

  it('an amount threshold stored under definition.filters actually filters', () => {
    // No donor has >= 1000 lifetime giving, so no one matches. If the wrapper
    // were read instead, `count` (=1) is not a filter and everyone would match.
    const matched = donorsForAudience(
      segmentAudience(segmentWith({ amountRange: [1000, null] })),
      allDonors,
      emptyBuckets,
      {},
    );
    expect(matched).toEqual([]);
  });

  it('falls back to matching all when definition.filters is missing', () => {
    const seg: DonorSegment = {
      id: 'seg-2',
      nonprofit_id: 'np',
      name: 'All',
      definition: {},
      created_by: null,
      created_at: '',
      updated_at: '',
    };
    expect(donorsForAudience(segmentAudience(seg), allDonors, emptyBuckets, {})).toEqual(allDonors);
  });
});

describe('donorsForAudience — fiscal year is threaded into the segment match', () => {
  it('a LYBUNT segment is anchored to the org fiscal year, not assumed calendar', () => {
    const audience = segmentAudience(segmentWith({ givingRecency: 'lybunt' }));
    // July-June org: 2026-05-01 is in the year that ended in June -> LYBUNT.
    expect(
      donorsForAudience(audience, allDonors, emptyBuckets, {
        now: NOW,
        fiscalYearStartMonth: JULY,
      }),
    ).toEqual([gaveLastYear]);
    // Calendar org: 2026-05-01 is in 2026, the year still open -> current, excluded.
    expect(
      donorsForAudience(audience, allDonors, emptyBuckets, {
        now: NOW,
        fiscalYearStartMonth: 1,
      }),
    ).toEqual([]);
  });

  it('omitting the context defaults to a calendar year (parity with the builder)', () => {
    const matched = donorsForAudience(
      segmentAudience(segmentWith({ givingRecency: 'lybunt' })),
      allDonors,
      emptyBuckets,
      { now: NOW },
    );
    // On a calendar year read at Sep 2026, every gift here is current (2026)
    // or earlier, never LYBUNT, so no one matches a LYBUNT segment.
    expect(matched).toEqual([]);
  });
});

describe('donorsForAudience — non-segment audiences bypass the segment matcher', () => {
  it('"all" returns the full donor list', () => {
    expect(donorsForAudience({ type: 'all' }, allDonors, emptyBuckets, {})).toEqual(allDonors);
  });

  it('"bucket" returns the named bucket untouched', () => {
    const buckets: AttentionBuckets = {
      thankYous: [gaveThisYear],
      lapsing: [gaveLongAgo, gaveLastYear],
      newDonors: [],
    };
    expect(
      donorsForAudience({ type: 'bucket', bucket: 'lapsing' }, allDonors, buckets, {}),
    ).toEqual([gaveLongAgo, gaveLastYear]);
  });
});
