import { describe, expect, it } from 'vitest';
import { describeFiscalYear } from './FiscalYearField';

/**
 * The sentence under the control is the only feedback a user gets that they
 * picked the right month, so it has to be right at the boundary rather than
 * merely right in the middle of a year. Every case below is a UTC instant:
 * parsing these as local time is what moves a 1 July gift into the prior
 * fiscal year for a California org, which `src/lib/fiscalYear.ts` exists to
 * prevent.
 */
const at = (iso: string) => new Date(iso);

describe('describeFiscalYear', () => {
  it('names a calendar year without the FY prefix', () => {
    // A calendar-year org should never see "FY2026": the prefix is the signal
    // that the year is NOT the calendar one.
    expect(describeFiscalYear(1, at('2026-08-20T00:00:00Z'))).toBe(
      'Your current fiscal year is 2026, running January to December 2026.',
    );
  });

  it('labels a July-June year by the calendar year it ENDS in', () => {
    expect(describeFiscalYear(7, at('2026-08-20T00:00:00Z'))).toBe(
      'Your current fiscal year is FY2027, running July 2026 to June 2027.',
    );
  });

  it('reports the year still in progress before the start month arrives', () => {
    // March on a July year is still FY2026, which began the previous July.
    expect(describeFiscalYear(7, at('2026-03-01T00:00:00Z'))).toBe(
      'Your current fiscal year is FY2026, running July 2025 to June 2026.',
    );
  });

  it('rolls over on the first day of the start month, not the last', () => {
    expect(describeFiscalYear(7, at('2026-06-30T23:59:59Z'))).toContain('FY2026');
    expect(describeFiscalYear(7, at('2026-07-01T00:00:00Z'))).toContain('FY2027');
  });

  it('ends the year on the last day of the preceding month', () => {
    // October start means the year ends in September, and the naive
    // "start month minus one" is only correct because the step back is a full
    // day from an exclusive UTC bound rather than a month subtraction.
    expect(describeFiscalYear(10, at('2026-11-01T00:00:00Z'))).toBe(
      'Your current fiscal year is FY2027, running October 2026 to September 2027.',
    );
  });

  it('treats a February start correctly across a leap year', () => {
    expect(describeFiscalYear(2, at('2024-05-01T00:00:00Z'))).toBe(
      'Your current fiscal year is FY2025, running February 2024 to January 2025.',
    );
  });

  it('falls back to a calendar year for anything out of range', () => {
    // normalizeFiscalStartMonth clamps, and the sentence must follow it rather
    // than render "month 0" or crash on an out-of-bounds MONTHS lookup.
    for (const bad of [0, 13, -1, Number.NaN, null, undefined]) {
      expect(describeFiscalYear(bad as unknown as number, at('2026-08-20T00:00:00Z'))).toBe(
        'Your current fiscal year is 2026, running January to December 2026.',
      );
    }
  });
});
