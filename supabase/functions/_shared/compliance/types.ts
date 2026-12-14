// Compliance spine — S0 types.
//
// The spine derives a nonprofit's obligations rather than storing them: the org
// supplies an EIN, we look up the IRS Business Master File row we already hold
// (`nonprofits_bmf_raw`, 1.97M rows), and compute what they owe and when.
//
// Everything here is PURE. No I/O, no clock, no model. Correctness lives in a
// function that can be unit-tested to the day, which is the whole point: the
// compliance layer must not depend on Phil being right.

/** Federal annual-return forms this engine can name. */
export type FederalForm = '990' | '990-EZ' | '990-N' | '990-PF' | '990-BL';

/**
 * The facts the engine reasons from. Field names mirror the BMF payload keys so
 * a reader can trace any output back to the source row.
 */
export interface BmfFingerprint {
  einNorm: string;
  /** BMF FILING_REQ_CD — the IRS's own encoding of which return is required. */
  filingReqCd: string;
  /** BMF PF_FILING_REQ_CD — '1' when the org files 990-PF. */
  pfFilingReqCd?: string | null;
  /** BMF ACCT_PD — fiscal-year-end month, '01'..'12'. */
  acctPd: string;
  /** BMF STATUS — '01' is active-exempt. */
  status?: string | null;
  /** The org's own figures, when known. BMF's REVENUE_AMT/ASSET_AMT are often blank. */
  grossReceipts?: number | null;
  totalAssets?: number | null;
}

/**
 * Where a rule comes from. `verifiedOn` is null until a HUMAN has checked the
 * rule against the cited source — see the warning in federalRules.ts. A rule
 * with verifiedOn === null must never drive a user-facing deadline.
 */
export interface RuleAuthority {
  cite: string;
  url: string;
  verifiedOn: string | null;
}

/**
 * How much the engine actually knows.
 * - `derived`   — one form, computed from the facts.
 * - `ambiguous` — a return is owed but the facts don't pin the form down.
 * - `unknown`   — we cannot reason about this org at all.
 *
 * `ambiguous` and `unknown` are first-class on purpose. Silently guessing is the
 * failure that ends the product: an org told nothing is due reads it as a clean
 * bill of health.
 */
export type Certainty = 'derived' | 'ambiguous' | 'unknown';

export interface FederalReturnObligation {
  kind: 'federal-annual-return';
  /** The single form owed, or null when `certainty` is 'ambiguous'. */
  form: FederalForm | null;
  formLabel: string;
  /** Every form still in play. One entry when `certainty` is 'derived'. */
  candidateForms: FederalForm[];
  certainty: Certainty;
  /** ISO date, last day of the fiscal year this return covers. */
  fiscalYearEnd: string;
  /**
   * ISO date. The statutory deadline, NOT adjusted for weekends or federal
   * holidays (IRC §7503 can push the real deadline later). We deliberately show
   * the earlier date: filing early is safe, filing late is not.
   */
  statutoryDueDate: string;
  extensionAvailable: boolean;
  /** ISO date of the Form 8868 extended deadline, or null when none exists. */
  extendedDueDate: string | null;
  authority: RuleAuthority[];
  /** Human-readable derivation trace: why we say this applies to you. */
  trace: string[];
}

/**
 * `known-clear` is a real, earned answer — a church with FILING_REQ_CD 06 owes
 * no 990 and we can prove it with the code. It is NOT the same as `unknown`,
 * and the two must never render alike.
 */
export type FederalDerivation =
  | { outcome: 'obligation'; obligation: FederalReturnObligation }
  | { outcome: 'known-clear'; reason: string; authority: RuleAuthority[]; trace: string[] }
  | { outcome: 'unknown'; reason: string; trace: string[] };

// ─── Gift acknowledgment (S2) ───────────────────────────────────────────────

/** One contribution, as the acknowledgment engine needs to see it. */
export interface ContributionFacts {
  id: string;
  /** Contribution amount in whole currency units. */
  amount: number;
  currency: string;
  /** ISO date the gift was received. */
  receivedDate: string;
  /** Row status. Only settled gifts carry an obligation. */
  status: string;
  /**
   * The tax-deductible portion. When it is LESS than `amount`, the org gave the
   * donor something back and this is a quid pro quo contribution.
   *
   * null means UNKNOWN, never "nothing was given back". On production today this
   * column is populated on 0 of 4 rows, so reading null as "no goods or
   * services" would report zero disclosure obligations forever — a false
   * all-clear manufactured by an empty column.
   */
  deductibleAmount: number | null;
  /**
   * When the org recorded thanking the donor. NOT proof of a compliant written
   * acknowledgment: a thank-you note is not automatically a §170(f)(8)
   * contemporaneous written acknowledgment, which must state the amount and
   * whether goods or services were provided.
   */
  thankedAt: string | null;
}

export type AcknowledgmentKind =
  /** §170(f)(8) — a $250+ gift needs a contemporaneous written acknowledgment. */
  | 'substantiation'
  /** §6115 — a quid pro quo gift over $75 needs a written disclosure. */
  | 'quid-pro-quo-disclosure';

/**
 * Who is exposed when this is missed. The two rules are NOT the same and are
 * routinely conflated:
 * - `donor` — the donor loses their charitable deduction. §170(f)(8) carries no
 *   penalty against the organization.
 * - `organization` — §6714 penalises the ORG $10 per contribution, capped at
 *   $5,000 per fundraising event or mailing.
 */
export type ExposureBearer = 'donor' | 'organization';

export interface AcknowledgmentObligation {
  kind: AcknowledgmentKind;
  contributionId: string;
  certainty: Certainty;
  exposure: ExposureBearer;
  /** What the org has to do, in the ED's words. */
  requirement: string;
  authority: RuleAuthority[];
  trace: string[];
}

export interface AcknowledgmentDerivation {
  obligations: AcknowledgmentObligation[];
  /** Contributions the engine positively cleared, with the reason. */
  clear: Array<{ contributionId: string; reason: string }>;
  /** Contributions the engine could not judge. Never silently dropped. */
  unknown: Array<{ contributionId: string; reason: string }>;
}
