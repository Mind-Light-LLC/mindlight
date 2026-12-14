// Compliance spine — S2 gift acknowledgment rules.
//
// ┌─────────────────────────────────────────────────────────────────────────┐
// │ EVERY RULE HERE IS UNVERIFIED (verifiedOn: null). See verification.ts.  │
// └─────────────────────────────────────────────────────────────────────────┘
//
// TWO DIFFERENT RULES, ROUTINELY CONFLATED. Getting this wrong misdirects the
// org's attention to the wrong risk:
//
//   §170(f)(8) — substantiation. A gift of $250 OR MORE needs a contemporaneous
//   written acknowledgment. If it is missing, the DONOR loses their deduction.
//   There is NO penalty against the organization. The exposure is the
//   relationship and the donor's tax bill.
//
//   §6115 — quid pro quo disclosure. If the org gives something back and the
//   gift is MORE THAN $75, the org must furnish a written disclosure stating
//   that the deductible amount is limited to the excess over the value of what
//   was received, plus a good-faith estimate of that value. §6714 penalises the
//   ORGANIZATION $10 per contribution, capped at $5,000 per fundraising event
//   or mailing. This is the org's own legal exposure.
//
// Note the thresholds differ ($250 vs $75) and so do the comparisons
// ("or more" vs "in excess of"). Both are load-bearing.

import type { RuleAuthority } from './types.ts';
import { assertAuthoritiesVerified } from './verification.ts';

export const ACK_AUTHORITY = {
  pub1771: {
    cite: 'IRS Publication 1771 — Charitable Contributions: Substantiation and Disclosure Requirements',
    url: 'https://www.irs.gov/pub/irs-pdf/p1771.pdf',
    verifiedOn: null,
  },
  substantiation: {
    cite: 'IRC §170(f)(8) — contemporaneous written acknowledgment required for contributions of $250 or more',
    url: 'https://www.irs.gov/charities-non-profits/charitable-organizations/substantiating-charitable-contributions',
    verifiedOn: null,
  },
  quidProQuo: {
    cite: 'IRC §6115 — written disclosure required for quid pro quo contributions in excess of $75',
    url: 'https://www.irs.gov/charities-non-profits/charitable-organizations/charitable-contributions-quid-pro-quo-contributions',
    verifiedOn: null,
  },
  quidProQuoPenalty: {
    cite: 'IRC §6714 — $10 per contribution for failure to disclose, capped at $5,000 per fundraising event or mailing',
    url: 'https://www.irs.gov/charities-non-profits/charitable-organizations/charitable-contributions-quid-pro-quo-contributions',
    verifiedOn: null,
  },
} as const satisfies Record<string, RuleAuthority>;

/** §170(f)(8) applies at $250 OR MORE. The comparison is inclusive. */
export const SUBSTANTIATION_THRESHOLD = 250;
/** §6115 applies to quid pro quo gifts IN EXCESS OF $75. The comparison is exclusive. */
export const QUID_PRO_QUO_THRESHOLD = 75;
/** §6714 penalty per undisclosed contribution. */
export const QPQ_PENALTY_PER_CONTRIBUTION = 10;
/** §6714 cap, per fundraising event or mailing. */
export const QPQ_PENALTY_CAP = 5_000;

/**
 * Donation row statuses that represent a settled gift. Only these carry an
 * obligation; anything else is `unknown` rather than assumed away.
 *
 * Production carries exactly one status today ('completed', 4 rows), so this
 * list is under-informed by real data and will need widening as connectors
 * (Stripe, LGL, Salesforce) populate their own vocabularies.
 */
export const SETTLED_STATUSES: readonly string[] = ['completed'];

/** Currencies the US rules apply to as written. */
export const SUPPORTED_CURRENCIES: readonly string[] = ['usd'];

/** Ship gate for the acknowledgment corpus. See verification.ts. */
export function assertAckRulesVerified(): void {
  assertAuthoritiesVerified(ACK_AUTHORITY, 'gift acknowledgment');
}
