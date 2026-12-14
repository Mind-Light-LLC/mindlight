import { describe, expect, it } from 'vitest';
import { formatLibraryDate } from './filesFormatters';

const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

describe('formatLibraryDate - null / invalid / type contract (any TZ)', () => {
  it('returns null for null/empty/invalid input', () => {
    expect(formatLibraryDate(null)).toBeNull();
    expect(formatLibraryDate('')).toBeNull();
    expect(formatLibraryDate('not-a-date')).toBeNull();
    expect(formatLibraryDate('2026-13-40T99:99:99Z')).toBeNull();
  });

  it('returns a string for a valid timestamp', () => {
    expect(formatLibraryDate('2026-06-18T00:00:00Z')).toBeTypeOf('string');
  });

  it('rejects undefined at compile time (TS contract: string | null)', () => {
    // @ts-expect-error undefined is not assignable to `string | null`
    formatLibraryDate(undefined);
  });
});

describe('formatLibraryDate - renders the local calendar date (ground truth, any TZ)', () => {
  // The function must agree with the JS engine's own local-date formatting for the
  // same instant, regardless of the runner timezone. In UTC this is trivially true
  // for the old buggy code too; the assertion becomes meaningful in any non-UTC zone,
  // where a revert to getUTC* getters would make this fail.
  const cases = [
    '2026-06-27T03:00:00Z',
    '2026-06-18T00:00:00Z',
    '2026-06-26T22:00:00Z',
    '2026-01-15T23:59:59Z',
    '2026-12-31T23:59:59Z',
  ];

  it.each(cases)('matches new Date(%s).toLocaleDateString(en-US, short/numeric/numeric)', (iso) => {
    const expected = new Date(iso).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(formatLibraryDate(iso)).toBe(expected);
  });
});

describe.runIf(tz === 'UTC')('formatLibraryDate - UTC deterministic assertions', () => {
  it('renders the UTC calendar date in the MMM d, yyyy shape', () => {
    expect(formatLibraryDate('2026-06-18T00:00:00Z')).toBe('Jun 18, 2026');
    expect(formatLibraryDate('2026-06-27T03:00:00Z')).toBe('Jun 27, 2026');
    expect(formatLibraryDate('2026-01-15T23:59:59Z')).toBe('Jan 15, 2026');
    expect(formatLibraryDate('2026-12-31T23:59:59Z')).toBe('Dec 31, 2026');
  });
});

describe.runIf(tz === 'America/Los_Angeles')(
  'formatLibraryDate - America/Los_Angeles deterministic assertions (UTC-7 in PDT)',
  () => {
    it('renders the LOCAL date when the local day differs from the UTC day', () => {
      // 03:00 UTC on Jun 27 is 20:00 PDT on Jun 26 (the day it happened for the viewer)
      expect(formatLibraryDate('2026-06-27T03:00:00Z')).toBe('Jun 26, 2026');
    });

    it('renders the local date at the exact first PDT-midnight instant (07:00Z = Jun 27 00:00 PDT)', () => {
      expect(formatLibraryDate('2026-06-27T07:00:00Z')).toBe('Jun 27, 2026');
    });
  },
);

describe.runIf(tz === 'Asia/Tokyo')(
  'formatLibraryDate - Asia/Tokyo deterministic assertions (UTC+9)',
  () => {
    it('renders the LOCAL date east of UTC when the local day differs from the UTC day', () => {
      // 22:00 UTC on Jun 26 is 07:00 JST on Jun 27
      expect(formatLibraryDate('2026-06-26T22:00:00Z')).toBe('Jun 27, 2026');
    });
  },
);
