import { describe, it, expect } from 'vitest';
import {
  countStoredSegment,
  describeStoredSegment,
  matchesStoredSegment,
  normalizeStoredFilters,
} from './segmentMatch';
import { donorMatchesFilters } from '../donor-segment-builder/helpers';

const daysAgo = (n: number): string => new Date(Date.now() - n * 86400000).toISOString();

describe('normalizeStoredFilters — JSON round-trip safety', () => {
  it('restores a null (JSON-serialized Infinity) upper bound to an open bound', () => {
    // `{ amountRange: [1000, Infinity] }` becomes `[1000, null]` after JSON.
    const norm = normalizeStoredFilters({ amountRange: [1000, null] });
    expect(norm.amountRange[0]).toBe(1000);
    expect(norm.amountRange[1]).toBe(Infinity);
  });

  it('fills missing keys from defaults (partial stored payload)', () => {
    const norm = normalizeStoredFilters({ giftCountRange: [3, null] });
    expect(norm.amountRange).toEqual([0, Infinity]);
    expect(norm.sources).toEqual([]);
    expect(norm.hasEmail).toBeNull();
  });

  it('re-applying a saved segment in the builder restores open bounds (save -> JSONB -> click)', () => {
    // The builder saves `[1000, Infinity]`; JSONB round-trips it to `[1000, null]`.
    // SegmentActions feeds the stored payload through normalizeStoredFilters, so
    // the restored filters must match donors again via the builder's own matcher.
    const stored = JSON.parse(JSON.stringify({ amountRange: [1000, Infinity] }));
    expect(stored.amountRange).toEqual([1000, null]);
    const restored = normalizeStoredFilters(stored);
    expect(restored.amountRange).toEqual([1000, Infinity]);
    const major = { totalGiven: 2500, giftCount: 4, lastGift: null, sources: ['stripe'] };
    const small = { totalGiven: 250, giftCount: 1, lastGift: null, sources: ['manual'] };
    expect(donorMatchesFilters(major, restored)).toBe(true);
    expect(donorMatchesFilters(small, restored)).toBe(false);
  });
});

describe('matchesStoredSegment — applying a saved segment to the directory', () => {
  const major = {
    id: 'a',
    totalGiven: 2500,
    giftCount: 4,
    lastGift: daysAgo(30),
    sources: ['stripe'],
  };
  const small = {
    id: 'b',
    totalGiven: 250,
    giftCount: 1,
    lastGift: daysAgo(10),
    sources: ['manual'],
  };

  it('keeps donors above a $1,000 threshold and drops those below (round-tripped Infinity)', () => {
    const majorSegment = { amountRange: [1000, null] };
    expect(matchesStoredSegment(major, majorSegment)).toBe(true);
    expect(matchesStoredSegment(small, majorSegment)).toBe(false);
  });

  it('a first-time segment (exactly one gift) keeps single-gift donors only', () => {
    const firstTime = { giftCountRange: [1, 1] };
    expect(matchesStoredSegment(small, firstTime)).toBe(true);
    expect(matchesStoredSegment(major, firstTime)).toBe(false);
  });

  it('an empty / "All" definition matches every donor', () => {
    expect(matchesStoredSegment(major, {})).toBe(true);
    expect(matchesStoredSegment(small, {})).toBe(true);
    expect(matchesStoredSegment(major, null)).toBe(true);
  });

  it('a source-scoped segment keeps only donors carrying that source', () => {
    const stripeOnly = { sources: ['stripe'] };
    expect(matchesStoredSegment(major, stripeOnly)).toBe(true);
    expect(matchesStoredSegment(small, stripeOnly)).toBe(false);
  });

  it('computes live counts and describes stored segments as plain sentences', () => {
    const majorSegment = { amountRange: [1000, null] };
    expect(countStoredSegment([major, small], majorSegment)).toEqual({
      count: 1,
      totalGiving: 2500,
    });
    expect(describeStoredSegment(majorSegment)).toBe('Gave $1,000 or more, ever');
    expect(describeStoredSegment({ givingRecency: 'lybunt' })).toBe(
      'Gave last fiscal year, nothing this one',
    );
  });
});
