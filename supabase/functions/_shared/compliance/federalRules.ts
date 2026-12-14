// Compliance spine — S0 federal rule corpus.
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ EVERY RULE HERE IS UNVERIFIED. `verifiedOn` is null across the board.   │
// │ These were transcribed from IRS guidance by an agent, NOT checked by a  │
// │ human against the source. No rule may drive a user-facing deadline      │
// │ until someone opens the cited URL and stamps verifiedOn.                │
// │ `assertRulesVerified()` below is the gate.                              │
// └─────────────────────────────────────────────────────────────────────────┘
//
// Why the paranoia: the IRS's OWN BMF legend still describes FILING_REQ_CD 02
// as "income less than $25,000 per year" when the 990-N gross-receipts
// threshold has been $50,000 since 2010. The primary source is stale. A rule
// corpus is a maintenance liability, not a build — which is why every rule
// carries its authority and a verification stamp instead of being hardcoded.

import type { FederalForm, RuleAuthority } from './types.ts';
import { assertAuthoritiesVerified } from './verification.ts';

export const AUTHORITY = {
  bmfLegend: {
    cite: 'IRS Exempt Organizations Business Master File Extract — record layout and code legend',
    url: 'https://www.irs.gov/charities-non-profits/exempt-organizations-business-master-file-extract-eo-bmf',
    verifiedOn: null,
  },
  whenToFile: {
    cite: 'IRS Instructions for Form 990, "When To File" — 15th day of the 5th month after the accounting period ends',
    url: 'https://www.irs.gov/instructions/i990',
    verifiedOn: null,
  },
  extension: {
    cite: 'IRS Form 8868 — automatic 6-month extension of time to file an exempt organization return',
    url: 'https://www.irs.gov/forms-pubs/about-form-8868',
    verifiedOn: null,
  },
  ezThresholds: {
    cite: 'IRS Instructions for Form 990-EZ — gross receipts under $200,000 and total assets under $500,000',
    url: 'https://www.irs.gov/instructions/i990ez',
    verifiedOn: null,
  },
  postcard: {
    cite: 'IRS Form 990-N (e-Postcard) — small exempt organizations; no extension is available',
    url: 'https://www.irs.gov/charities-non-profits/annual-electronic-filing-requirement-for-small-exempt-organizations-form-990-n-e-postcard',
    verifiedOn: null,
  },
  revocation: {
    cite: 'IRS — automatic revocation of exemption after three consecutive years of non-filing',
    url: 'https://www.irs.gov/charities-non-profits/charitable-organizations/automatic-revocation-of-exemption',
    verifiedOn: null,
  },
  privateFoundation: {
    cite: 'IRS Instructions for Form 990-PF — return of private foundation',
    url: 'https://www.irs.gov/instructions/i990pf',
    verifiedOn: null,
  },
} as const satisfies Record<string, RuleAuthority>;

/** 990-EZ is permitted only under BOTH thresholds. See AUTHORITY.ezThresholds. */
export const EZ_GROSS_RECEIPTS_CEILING = 200_000;
export const EZ_TOTAL_ASSETS_CEILING = 500_000;

export interface FilingReqRule {
  /** The IRS legend text for this code, quoted rather than paraphrased. */
  legend: string;
  /** Forms still in play. Empty means no annual return is required. */
  candidateForms: FederalForm[];
  requiresReturn: boolean;
  /** Set when the code alone cannot settle the obligation. */
  ambiguous?: boolean;
  note?: string;
}

/**
 * BMF FILING_REQ_CD → what it means. Codes absent from this table derive to
 * `unknown` rather than being assumed harmless.
 */
export const FILING_REQ_RULES: Readonly<Record<string, FilingReqRule>> = {
  '00': {
    legend: '990 — Not required to file (all other)',
    candidateForms: [],
    requiresReturn: false,
  },
  '01': {
    legend: '990 (all other) or 990-EZ return',
    candidateForms: ['990', '990-EZ'],
    requiresReturn: true,
    note:
      'The BMF code does not distinguish 990 from 990-EZ. That turns on gross receipts and total ' +
      "assets, which the BMF often leaves blank. Without the org's own figures this stays ambiguous.",
  },
  '02': {
    legend: '990 — Required to file Form 990-N — Income less than $25,000 per year',
    candidateForms: ['990-N'],
    requiresReturn: true,
    note:
      'The legend\'s "$25,000" is STALE — the 990-N gross-receipts threshold has been $50,000 ' +
      'since 2010. The code is still a reliable signal of the 990-N class; the dollar figure in ' +
      'the IRS legend is not. Do not surface that number to a user.',
  },
  '03': {
    legend: '990 — Group return',
    candidateForms: ['990'],
    requiresReturn: true,
    ambiguous: true,
    note:
      'A central organization may file a group return covering this org, in which case it owes ' +
      'nothing separately. The BMF row alone cannot tell us. Surface, do not resolve.',
  },
  '04': {
    legend: '990 — Required to file Form 990-BL, Black Lung Trusts',
    candidateForms: ['990-BL'],
    requiresReturn: true,
  },
  '06': {
    legend: '990 — Not required to file (church)',
    candidateForms: [],
    requiresReturn: false,
  },
  '07': {
    legend: '990 — Government 501(c)(1)',
    candidateForms: [],
    requiresReturn: false,
  },
  '13': {
    legend: '990 — Not required to file (religious organization)',
    candidateForms: [],
    requiresReturn: false,
  },
  '14': {
    legend: '990 — Not required to file (instrumentalities of states or political subdivisions)',
    candidateForms: [],
    requiresReturn: false,
  },
};

/** BMF STATUS code for an active exempt organization. */
export const STATUS_ACTIVE_EXEMPT = '01';

/** BMF PF_FILING_REQ_CD value meaning "files Form 990-PF". */
export const PF_FILING_REQUIRED = '1';
/** BMF PF_FILING_REQ_CD value meaning "no 990-PF". */
export const PF_FILING_NOT_REQUIRED = '0';

/**
 * The only PF_FILING_REQ_CD values we understand. Anything else derives to
 * `unknown` rather than being read as "not a private foundation".
 *
 * This matters more than its size suggests. Of the 139,171 active orgs carrying
 * FILING_REQ_CD 00 ("not required to file"), 132,905 — 95.5% — are private
 * foundations with PF_FILING_REQ_CD 1. They owe a 990-PF; the 00 only means
 * they owe no Form 990. Reading FILING_REQ_CD before PF_FILING_REQ_CD would
 * hand a false all-clear to 132,905 foundations, which is the exact failure
 * this engine exists to prevent. Codes 2 and 3 (215 active orgs) appear ONLY
 * alongside 00, are undocumented in the legend we cite, and so are precisely
 * the rows where a guess would be indistinguishable from a proof.
 *
 * Counts verified against nonprofits_bmf_raw on 2026-07-16 (snapshot 2026-07-01).
 */
export const PF_CODES_MODELLED: readonly string[] = [PF_FILING_NOT_REQUIRED, PF_FILING_REQUIRED];

/**
 * The ship gate. Call this anywhere a derived deadline would reach a human.
 * It throws while any rule is unverified, so S0 cannot quietly graduate into a
 * user-facing surface on the strength of transcribed-from-memory rules.
 */
export function assertRulesVerified(): void {
  assertAuthoritiesVerified(AUTHORITY, 'federal filing');
}
