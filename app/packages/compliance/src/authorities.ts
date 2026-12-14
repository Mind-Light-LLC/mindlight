/**
 * Every rule this engine cites, in one place.
 *
 * Collected here rather than inlined at each evaluator so the set can be
 * reviewed as a set. A citation that drifts out of date is worse than no
 * citation, because it is the part a reader trusts without checking, and
 * scattering them across six files is how one goes stale unnoticed.
 *
 * URL discipline: `url` is null unless the address is one whose shape is
 * stable and verifiable. Cornell LII's `/uscode/text/26/<section>` and the
 * IRS's `/forms-pubs/about-form-<n>` both are. FASB's codification sits behind
 * a login and the CFR's section paths vary by subpart, so those carry null
 * rather than a plausible-looking guess — a citation the reader can read is
 * worth more than a link that 404s, and a wrong link costs the trust the
 * citation was there to earn.
 */

import type { Authority } from './types.ts';

const IRC = (section: string) => `https://www.law.cornell.edu/uscode/text/26/${section}`;

export const AUTHORITIES = {
  annualReturn: {
    citation: 'IRC 6033(a)(1)',
    requirement:
      'Every organization exempt under 501(a) must file an annual return of its gross income, receipts, and disbursements.',
    url: IRC('6033'),
  },
  autoRevocation: {
    citation: 'IRC 6033(j)(1)',
    requirement:
      'Exempt status is revoked automatically when an organization fails to file a required annual return for three consecutive years.',
    url: IRC('6033'),
  },
  returnDueDate: {
    citation: 'Form 990 instructions, When To File',
    requirement:
      'The annual return is due by the 15th day of the 5th month after the end of the organization fiscal year.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  formThresholds: {
    citation: 'Form 990 instructions, Which Form To File',
    requirement:
      'Gross receipts normally at or under $50,000 file 990-N; gross receipts under $200,000 with assets under $500,000 may file 990-EZ; all others file the full 990.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  publicInspection: {
    citation: 'IRC 6104(d)',
    requirement:
      'An exempt organization must make its three most recent annual returns and its exemption application available for public inspection.',
    url: IRC('6104'),
  },
  governingBody: {
    citation: 'Form 990, Part VI, Line 1a and 1b',
    requirement:
      'The organization reports the number of voting members of its governing body and how many of them are independent.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  returnReview: {
    citation: 'Form 990, Part VI, Line 11b',
    requirement:
      'The organization describes the process by which its governing body reviews the Form 990 before it is filed.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  conflictOfInterest: {
    citation: 'Form 990, Part VI, Line 12a',
    requirement:
      'The organization reports whether it has a written conflict of interest policy, and whether officers and directors annually disclose interests that could give rise to conflicts.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  whistleblower: {
    citation: 'Form 990, Part VI, Line 13',
    requirement: 'The organization reports whether it has a written whistleblower policy.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  documentRetention: {
    citation: 'Form 990, Part VI, Line 14',
    requirement:
      'The organization reports whether it has a written document retention and destruction policy.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  compensationReview: {
    citation: 'Form 990, Part VI, Line 15a',
    requirement:
      'Compensation of the chief executive is set by an independent body using comparability data, and the deliberation and decision are contemporaneously documented.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  scheduleB: {
    citation: 'Form 990, Schedule B, General Rule',
    requirement:
      'An organization files Schedule B listing each contributor who gave $5,000 or more during the year.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  publicSupport: {
    citation: 'IRC 509(a)(1) and 170(b)(1)(A)(vi)',
    requirement:
      'A publicly supported charity must normally receive at least one third of its total support from the general public, measured over a five-year testing period.',
    url: IRC('509'),
  },
  functionalExpenses: {
    citation: 'Form 990, Part IX',
    requirement:
      'Expenses are reported split across program services, management and general, and fundraising.',
    url: 'https://www.irs.gov/forms-pubs/about-form-990',
  },
  netAssetClassification: {
    citation: 'FASB ASC 958-205-45',
    requirement:
      'Net assets are classified by the presence or absence of DONOR-imposed restrictions. A board designation is not a donor restriction and belongs in net assets without donor restrictions.',
    url: null,
  },
  restrictionRelease: {
    citation: 'FASB ASC 958-205-45 and 958-605',
    requirement:
      'A donor restriction is released when its purpose is fulfilled or its time period elapses, and the net assets are reclassified in the period the release occurs.',
    url: null,
  },
  grantAgreementTerms: {
    citation: 'Grant agreement terms',
    requirement:
      'Award funds are spent only on the cost categories the agreement allows and only within the project period it defines.',
    url: null,
  },
  costSubstantiation: {
    citation: '2 CFR 200.403 and 200.302(b)',
    requirement:
      'A cost charged to an award must be allowable under the award terms and supported by source documentation in the recipient records.',
    url: null,
  },
  irsStatusEvidence: {
    citation: 'IRS Tax Exempt Organization Search',
    requirement:
      'Exempt status shown to the public rests on a current check against the IRS published record, not on a one-time claim.',
    url: 'https://www.irs.gov/charities-non-profits/tax-exempt-organization-search',
  },
} as const satisfies Record<string, Authority>;
