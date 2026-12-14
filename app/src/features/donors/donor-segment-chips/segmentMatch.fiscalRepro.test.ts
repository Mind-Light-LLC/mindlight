import { describe, expect, it } from 'vitest';

import { DEFAULT_FILTERS } from '../donor-segment-builder/constants';
import { donorMatchesFilters } from '../donor-segment-builder/helpers';
import { matchesStoredSegment, normalizeStoredFilters } from './segmentMatch';

// September 2026 on a July-June year: FY2027 is open, FY2026 just ended.
// Same pinned clock and fixtures as fiscalSegments.test.ts, which exercises
// the builder path; this file holds the chips/persistence path to the same
// standard so the two halves can no longer each hide the other's gap.
const NOW = new Date('2026-09-15T00:00:00Z');
const JULY = 7; // July-June fiscal year
const JAN = 1; // calendar year

const donor = (lastGift: string | null) => ({
  id: lastGift ?? 'none',
  name: 'Test',
  email: 't@example.com',
  totalGiven: 500,
  giftCount: 2,
  lastGift,
  sources: ['stripe'],
  campaigns: [],
  affinity: { tier: 'steady', riskLevel: 'healthy' },
});

// Read at Sep 2026 on a July-June year: FY2027 is current, FY2026 just ended.
const gaveThisYear = donor('2026-08-01'); // FY2027 -> current
const gaveLastYear = donor('2026-05-01'); // FY2026 -> lapsed_last_year (LYBUNT)
const gaveLongAgo = donor('2021-03-01'); // FY2021 -> lapsed_earlier
const neverGave = donor(null); // no recorded gift -> never

const julyCtx = { now: NOW, fiscalYearStartMonth: JULY };

describe('normalizeStoredFilters — fiscal criterion survives the round-trip', () => {
  it('preserves a persisted givingRecency value (the dropped key)', () => {
    expect(normalizeStoredFilters({ givingRecency: 'lybunt' }).givingRecency).toBe('lybunt');
    expect(normalizeStoredFilters({ givingRecency: 'sybunt' }).givingRecency).toBe('sybunt');
    expect(normalizeStoredFilters({ givingRecency: 'current' }).givingRecency).toBe('current');
  });

  it('defaults to null (no fiscal filter) when the key is absent', () => {
    expect(normalizeStoredFilters({}).givingRecency).toBeNull();
    expect(normalizeStoredFilters(null).givingRecency).toBeNull();
    expect(normalizeStoredFilters(undefined).givingRecency).toBeNull();
  });

  it('coerces an unrecognized value to null rather than excluding everyone', () => {
    expect(normalizeStoredFilters({ givingRecency: 'bogus' }).givingRecency).toBeNull();
    expect(normalizeStoredFilters({ givingRecency: 42 }).givingRecency).toBeNull();
    expect(normalizeStoredFilters({ givingRecency: true }).givingRecency).toBeNull();
  });
});

describe('matchesStoredSegment — a saved LYBUNT chip filters the directory (the repro)', () => {
  it('keeps only the donor whose last gift fell in the previous fiscal year', () => {
    expect(matchesStoredSegment(gaveLastYear, { givingRecency: 'lybunt' }, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveThisYear, { givingRecency: 'lybunt' }, julyCtx)).toBe(false);
    expect(matchesStoredSegment(gaveLongAgo, { givingRecency: 'lybunt' }, julyCtx)).toBe(false);
    expect(matchesStoredSegment(neverGave, { givingRecency: 'lybunt' }, julyCtx)).toBe(false);
  });

  it('SYBUNT keeps last-year AND earlier, never the current-year or never givers', () => {
    // The superset behaviour the builder guarantees: a donor who lapsed last
    // year is in both lists. If this ever returned one row for the long-ago
    // donor only, the two buckets were made disjoint and the most recoverable
    // donors silently left the appeal.
    expect(matchesStoredSegment(gaveLastYear, { givingRecency: 'sybunt' }, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveLongAgo, { givingRecency: 'sybunt' }, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveThisYear, { givingRecency: 'sybunt' }, julyCtx)).toBe(false);
    expect(matchesStoredSegment(neverGave, { givingRecency: 'sybunt' }, julyCtx)).toBe(false);
  });

  it('"gave this year" keeps only the current-fiscal-year giver', () => {
    expect(matchesStoredSegment(gaveThisYear, { givingRecency: 'current' }, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveLastYear, { givingRecency: 'current' }, julyCtx)).toBe(false);
    expect(matchesStoredSegment(neverGave, { givingRecency: 'current' }, julyCtx)).toBe(false);
  });

  it('a never-giver is in neither lapsed list', () => {
    expect(matchesStoredSegment(neverGave, { givingRecency: 'lybunt' }, julyCtx)).toBe(false);
    expect(matchesStoredSegment(neverGave, { givingRecency: 'sybunt' }, julyCtx)).toBe(false);
  });

  it('a segment with no fiscal criterion still matches every donor (no regression)', () => {
    expect(matchesStoredSegment(gaveThisYear, {}, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveLastYear, {}, julyCtx)).toBe(true);
    expect(matchesStoredSegment(neverGave, {}, julyCtx)).toBe(true);
    expect(matchesStoredSegment(gaveThisYear, null, julyCtx)).toBe(true);
  });
});

describe('matchesStoredSegment — the chips path agrees with the builder path', () => {
  it('returns the same answer as donorMatchesFilters for every fiscal criterion', () => {
    // The chips path normalizes the stored object then reuses the builder's
    // matcher, so the two must agree for every donor and every criterion.
    const stored = { givingRecency: 'lybunt' };
    const builderFilters = { ...DEFAULT_FILTERS, ...normalizeStoredFilters(stored) };
    for (const d of [gaveThisYear, gaveLastYear, gaveLongAgo, neverGave]) {
      expect(matchesStoredSegment(d, stored, julyCtx)).toBe(
        donorMatchesFilters(d, builderFilters, julyCtx),
      );
    }
  });
});

describe('matchesStoredSegment — fiscal year is threaded, not assumed calendar', () => {
  // A gift on 1 May 2026, read on 15 Sep 2026:
  //   July-June org: it landed in FY2026, the year that ended in June. LYBUNT.
  //   Calendar org:   it landed in 2026, the year still open. Current.
  // One donor, one gift date, opposite answers. This is the entire reason the
  // start month is threaded into the chips path rather than assumed, and the
  // case a silent default to January gets wrong for every non-calendar org.
  it('the SAME gift is LYBUNT for a July org and current for a calendar org', () => {
    expect(
      matchesStoredSegment(
        gaveLastYear,
        { givingRecency: 'lybunt' },
        { now: NOW, fiscalYearStartMonth: JULY },
      ),
    ).toBe(true);
    expect(
      matchesStoredSegment(
        gaveLastYear,
        { givingRecency: 'lybunt' },
        { now: NOW, fiscalYearStartMonth: JAN },
      ),
    ).toBe(false);
    expect(
      matchesStoredSegment(
        gaveLastYear,
        { givingRecency: 'current' },
        { now: NOW, fiscalYearStartMonth: JAN },
      ),
    ).toBe(true);
  });

  it('omitting the context defaults to a calendar year (parity with the builder default)', () => {
    expect(
      donorMatchesFilters(
        gaveLastYear,
        { ...DEFAULT_FILTERS, givingRecency: 'lybunt' },
        { now: NOW },
      ),
    ).toBe(false);
    expect(matchesStoredSegment(gaveLastYear, { givingRecency: 'lybunt' }, { now: NOW })).toBe(
      false,
    );
  });
});
