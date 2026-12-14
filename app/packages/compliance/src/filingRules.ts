/**
 * Federal annual-return rules as DATED DATA.
 *
 * Before this file the 990-N ceiling and the 990-EZ thresholds were three named
 * constants in `filing.ts`. Named constants are honest about today and silent
 * about time: an organization's 2009 return was governed by different numbers,
 * and nothing in the engine could say so. Every number here carries the window
 * it was in force and the instrument that set it, and `ruleInForce` picks by
 * the date that governs the rule. For form-year thresholds that is the tax
 * year BEGINNING (Rev. Proc. 2011-15: "tax years beginning on or after January
 * 1, 2010"); due dates and revocation key on the period end. A year that began
 * before the earliest window returns null, and the evaluator says it does not
 * know rather than applying today's rule to 2005.
 *
 * Every window was verified against a fetched source on 2026-09-14 (IRS release
 * IR-2007-204, Rev. Proc. 2011-15 in I.R.B. 2011-3, and the 2025 Form 990
 * instructions). The shape mirrors the Edge pack `DatedValue`; it is declared
 * here as well because this package must not import Edge code, and TypeScript's
 * structural typing lets the two meet without a shared file.
 */

import { AUTHORITIES } from './authorities.ts';
import type { Authority } from './types.ts';

/** `YYYY-MM-DD`. Compares correctly as a string. */
export type IsoDate = string;

/** A value that holds only for a window of time, with the instrument that set it. */
export interface DatedRule<T> {
  readonly value: T;
  readonly effectiveFrom: IsoDate;
  readonly effectiveTo: IsoDate | null;
  readonly authority: Authority;
}

/** Above either floor the full Form 990 is required; below both, the 990-EZ may be filed. */
export interface FullReturnFloor {
  readonly grossReceipts: number;
  readonly totalAssets: number;
  /** True when reaching the floor exactly requires the full return (at or above). */
  readonly inclusive: boolean;
}

export interface FilingRules {
  readonly instrument: string;
  readonly dueDate: {
    /** Months after the period end; the 990 is due the 15th day of the 5th month, so 5. */
    readonly monthsAfterPeriodEnd: number;
    readonly day: number;
    readonly authority: Authority;
  };
  /** Gross receipts normally at or under this may file the e-Postcard instead of a return. */
  readonly postcardCeiling: readonly DatedRule<number>[];
  readonly fullReturnFloor: readonly DatedRule<FullReturnFloor>[];
  readonly autoRevocation: DatedRule<number>;
}

const IR_2007_204: Authority = {
  citation: 'IRS release IR-2007-204 (Dec. 20, 2007), Form 990 phase-in',
  requirement:
    'For the 2008 tax year organizations with gross receipts over $1.0 million or total assets over $2.5 million file the Form 990; for 2009 over $500,000 or over $1.25 million; from the 2010 tax year the thresholds are $200,000 gross receipts and $500,000 total assets, and the Form 990-N threshold rises from $25,000 to $50,000.',
  url: 'https://www.irs.gov/pub/irs-news/ir-07-204.pdf',
};

const REV_PROC_83_23: Authority = {
  citation: 'Rev. Proc. 83-23, 1983-1 C.B. 687, as described in Rev. Proc. 2011-15 section 2.05',
  requirement:
    'Organizations described in section 501(c), other than private foundations, whose annual gross receipts are normally not more than $25,000 are relieved of the Form 990 filing requirement. The exact 1983 effective day is not in the fetched source, so this window opens on the first day of that year.',
  url: 'https://www.irs.gov/irb/2011-03_IRB',
};

const REV_PROC_2011_15: Authority = {
  citation: 'Rev. Proc. 2011-15, 2011-3 I.R.B., sections 3 and 6',
  requirement:
    'An organization exempt under section 501(a) that normally has annual gross receipts of not more than $50,000 is not required to file an annual return and must instead submit the Form 990-N e-Postcard, applicable to annual returns filed for tax years beginning on or after January 1, 2010.',
  url: 'https://www.irs.gov/irb/2011-03_IRB',
};

const FORM_990_INSTRUCTIONS_2025: Authority = {
  citation: 'Instructions for Form 990 (2025), Who Must File',
  requirement:
    'Form 990 must be filed if gross receipts are greater than or equal to $200,000 or total assets at the end of the tax year are greater than or equal to $500,000; below both, Form 990-EZ may be filed.',
  url: 'https://www.irs.gov/instructions/i990',
};

export const US_FILING_RULES: FilingRules = {
  instrument: 'Form 990',
  dueDate: { monthsAfterPeriodEnd: 5, day: 15, authority: AUTHORITIES.returnDueDate },
  postcardCeiling: [
    {
      value: 25_000,
      effectiveFrom: '1983-01-01',
      effectiveTo: '2010-01-01',
      authority: REV_PROC_83_23,
    },
    { value: 50_000, effectiveFrom: '2010-01-01', effectiveTo: null, authority: REV_PROC_2011_15 },
  ],
  fullReturnFloor: [
    {
      value: { grossReceipts: 1_000_000, totalAssets: 2_500_000, inclusive: false },
      effectiveFrom: '2008-01-01',
      effectiveTo: '2009-01-01',
      authority: IR_2007_204,
    },
    {
      value: { grossReceipts: 500_000, totalAssets: 1_250_000, inclusive: false },
      effectiveFrom: '2009-01-01',
      effectiveTo: '2010-01-01',
      authority: IR_2007_204,
    },
    {
      value: { grossReceipts: 200_000, totalAssets: 500_000, inclusive: true },
      effectiveFrom: '2010-01-01',
      effectiveTo: null,
      authority: FORM_990_INSTRUCTIONS_2025,
    },
  ],
  autoRevocation: {
    value: 3,
    effectiveFrom: '2007-01-01',
    effectiveTo: null,
    authority: AUTHORITIES.autoRevocation,
  },
};

/** The rule in force on a date, or null when the series has no window there. */
export function ruleInForce<T>(
  series: readonly DatedRule<T>[],
  on: IsoDate | Date,
): DatedRule<T> | null {
  const asOf = typeof on === 'string' ? on : on.toISOString().slice(0, 10);
  return (
    series.find(
      (rule) =>
        rule.effectiveFrom <= asOf && (rule.effectiveTo === null || asOf < rule.effectiveTo),
    ) ?? null
  );
}
