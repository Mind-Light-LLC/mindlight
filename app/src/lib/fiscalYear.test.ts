import { describe, expect, it } from 'vitest';

import {
  classifyGivingRecency,
  fiscalYearEnd,
  fiscalYearOf,
  fiscalYearStart,
  formatFiscalYear,
  matchesGivingRecency,
  normalizeFiscalStartMonth,
} from './fiscalYear';

const JULY = 7;
const CALENDAR = 1;

describe('fiscalYearOf', () => {
  it('labels a calendar year by its own year', () => {
    // The January case is the one a generic formula gets wrong, and it is the
    // default for most orgs, so an off-by-one here would be near universal.
    expect(fiscalYearOf(new Date('2026-01-01T00:00:00Z'), CALENDAR)).toBe(2026);
    expect(fiscalYearOf(new Date('2026-12-31T00:00:00Z'), CALENDAR)).toBe(2026);
  });

  it('labels a July-June year by the year it ENDS', () => {
    expect(fiscalYearOf(new Date('2025-07-01T00:00:00Z'), JULY)).toBe(2026);
    expect(fiscalYearOf(new Date('2025-12-31T00:00:00Z'), JULY)).toBe(2026);
    expect(fiscalYearOf(new Date('2026-06-30T00:00:00Z'), JULY)).toBe(2026);
    expect(fiscalYearOf(new Date('2026-07-01T00:00:00Z'), JULY)).toBe(2027);
  });

  it('does not drift across the fiscal boundary in a negative UTC offset', () => {
    // A bare date string parses to UTC midnight. Read in local time west of
    // Greenwich that is the PREVIOUS day, which would move a 1 July gift into
    // the year that just ended for every California org.
    expect(fiscalYearOf(new Date('2025-07-01'), JULY)).toBe(2026);
    expect(fiscalYearOf(new Date('2025-06-30'), JULY)).toBe(2025);
  });
});

describe('fiscal year bounds', () => {
  it('brackets a calendar year', () => {
    expect(fiscalYearStart(2026, CALENDAR).toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(fiscalYearEnd(2026, CALENDAR).toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });

  it('brackets a July-June year on the year it ends', () => {
    expect(fiscalYearStart(2026, JULY).toISOString()).toBe('2025-07-01T00:00:00.000Z');
    expect(fiscalYearEnd(2026, JULY).toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('round-trips: every instant in the range labels back to the same year', () => {
    for (const month of [7, 1, 4, 10]) {
      const start = fiscalYearStart(2026, month);
      const lastInstant = new Date(fiscalYearEnd(2026, month).getTime() - 1);
      expect(fiscalYearOf(start, month)).toBe(2026);
      expect(fiscalYearOf(lastInstant, month)).toBe(2026);
    }
  });
});

describe('normalizeFiscalStartMonth', () => {
  it('falls back to January for anything unusable', () => {
    for (const bad of [undefined, null, 0, 13, -3, 'july', NaN, 7.5 * 2 - 8]) {
      expect(normalizeFiscalStartMonth(bad as unknown)).toBeGreaterThanOrEqual(1);
    }
    expect(normalizeFiscalStartMonth(0)).toBe(1);
    expect(normalizeFiscalStartMonth(13)).toBe(1);
    expect(normalizeFiscalStartMonth(undefined)).toBe(1);
    expect(normalizeFiscalStartMonth(7)).toBe(7);
  });
});

describe('classifyGivingRecency', () => {
  // A food bank on a July-June year, asked in September 2026. Current fiscal
  // year is FY2027 (Jul 2026 - Jun 2027); the year that just ended is FY2026.
  const now = new Date('2026-09-15T00:00:00Z');

  it('places a gift inside the open fiscal year as current', () => {
    expect(classifyGivingRecency('2026-08-01', now, JULY)).toBe('current');
  });

  it('places last fiscal year as LYBUNT', () => {
    expect(classifyGivingRecency('2026-06-30', now, JULY)).toBe('lapsed_last_year');
    expect(classifyGivingRecency('2025-07-01', now, JULY)).toBe('lapsed_last_year');
  });

  it('places anything older as lapsed_earlier', () => {
    expect(classifyGivingRecency('2025-06-30', now, JULY)).toBe('lapsed_earlier');
    expect(classifyGivingRecency('2019-01-01', now, JULY)).toBe('lapsed_earlier');
  });

  it('treats a post-dated gift as current, not lapsed', () => {
    // A pledge payment dated into next year would otherwise read as the
    // opposite of the truth.
    expect(classifyGivingRecency('2027-01-01', now, JULY)).toBe('current');
  });

  it('returns never for a donor with no gift date', () => {
    expect(classifyGivingRecency(null, now, JULY)).toBe('never');
    expect(classifyGivingRecency(undefined, now, JULY)).toBe('never');
    expect(classifyGivingRecency('', now, JULY)).toBe('never');
    expect(classifyGivingRecency('not a date', now, JULY)).toBe('never');
  });

  it('gives a different answer than a rolling 365-day window, on purpose', () => {
    // 2025-10-01 is 349 days before 2026-09-15, so a rolling "no gift in a
    // year" window calls this donor current. Against a July-June fiscal year
    // their last gift landed in the year that ended in June: they are LYBUNT.
    // If these ever agree, the fiscal boundary has stopped being applied.
    const gift = '2025-10-01';
    const daysSince = (now.getTime() - new Date(gift).getTime()) / 86_400_000;
    expect(daysSince).toBeLessThan(365);
    expect(classifyGivingRecency(gift, now, JULY)).toBe('lapsed_last_year');
  });
});

describe('matchesGivingRecency', () => {
  it('lybunt selects only last year', () => {
    expect(matchesGivingRecency('lapsed_last_year', 'lybunt')).toBe(true);
    expect(matchesGivingRecency('lapsed_earlier', 'lybunt')).toBe(false);
    expect(matchesGivingRecency('current', 'lybunt')).toBe(false);
    expect(matchesGivingRecency('never', 'lybunt')).toBe(false);
  });

  it('SYBUNT INCLUDES the LYBUNT donors', () => {
    // The whole point. Exclusive buckets are right for a label and wrong for a
    // selection: dropping lapsed_last_year here would quietly remove the most
    // recoverable donors from the SYBUNT appeal.
    expect(matchesGivingRecency('lapsed_last_year', 'sybunt')).toBe(true);
    expect(matchesGivingRecency('lapsed_earlier', 'sybunt')).toBe(true);
    expect(matchesGivingRecency('current', 'sybunt')).toBe(false);
    expect(matchesGivingRecency('never', 'sybunt')).toBe(false);
  });

  it('a never-giver is in no lapsed list', () => {
    // They cannot have lapsed from a year they never gave in.
    expect(matchesGivingRecency('never', 'sybunt')).toBe(false);
    expect(matchesGivingRecency('never', 'lybunt')).toBe(false);
  });

  it('a null filter matches everything', () => {
    for (const b of ['current', 'lapsed_last_year', 'lapsed_earlier', 'never'] as const) {
      expect(matchesGivingRecency(b, null)).toBe(true);
    }
  });
});

describe('formatFiscalYear', () => {
  it('says FY only when the year is not the calendar year', () => {
    expect(formatFiscalYear(2026, CALENDAR)).toBe('2026');
    expect(formatFiscalYear(2026, JULY)).toBe('FY2026');
  });
});
