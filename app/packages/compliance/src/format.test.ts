import { describe, expect, it } from 'vitest';

import { dayOf, hasEvidence, isoDay, longDate, namesOf, usd } from './format.ts';

describe('usd', () => {
  it('rounds to whole dollars and groups', () => {
    expect(usd(1234.56)).toBe('$1,235');
    expect(usd(0)).toBe('$0');
  });
});

describe('dates', () => {
  it('formats a UTC calendar day and a long date', () => {
    const d = new Date('2026-05-15T00:00:00Z');
    expect(isoDay(d)).toBe('2026-05-15');
    expect(longDate(d)).toBe('May 15, 2026');
  });
});

describe('namesOf', () => {
  it('lists up to three names in full', () => {
    expect(namesOf(['Alpha', 'Beta', 'Gamma'])).toBe('Alpha, Beta, Gamma');
  });

  it('counts the rest past three, so a finding stays readable', () => {
    expect(namesOf(['A', 'B', 'C', 'D', 'E'])).toBe('A, B, C and 2 more');
  });

  it('handles an empty list', () => {
    expect(namesOf([])).toBe('');
  });
});

describe('hasEvidence', () => {
  /**
   * An empty array and an empty object are what the database stores by default,
   * so treating either as substantiation would pass every unsupported charge.
   */
  it('reads the database defaults as no evidence', () => {
    expect(hasEvidence([])).toBe(false);
    expect(hasEvidence({})).toBe(false);
    expect(hasEvidence(null)).toBe(false);
    expect(hasEvidence(undefined)).toBe(false);
  });

  it('reads a populated array or object as evidence', () => {
    expect(hasEvidence([{ receipt: 'r1' }])).toBe(true);
    expect(hasEvidence({ receipt: 'r1' })).toBe(true);
  });

  it('does not accept a bare string or number as evidence', () => {
    expect(hasEvidence('receipt')).toBe(false);
    expect(hasEvidence(1)).toBe(false);
  });
});

describe('dayOf', () => {
  it('returns epoch ms for a parseable date', () => {
    expect(dayOf('2026-05-15')).toBe(Date.parse('2026-05-15'));
  });

  it('returns null rather than NaN for absent or unparseable input', () => {
    expect(dayOf(null)).toBeNull();
    expect(dayOf('')).toBeNull();
    expect(dayOf('not a date')).toBeNull();
  });
});
