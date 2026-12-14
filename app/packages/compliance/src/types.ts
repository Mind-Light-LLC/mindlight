/**
 * The vocabulary of the compliance obligation engine.
 *
 * Every verdict this engine produces is DERIVED, never generated. A model may
 * explain a finding, draft a narrative about it, or answer questions on it. A
 * model may not decide it. That line exists because the number a director
 * repeats to a board has to be one we can show the arithmetic for, and because
 * `compliance_reports.compliance_score` — the 0-100 a free-text prompt returns
 * today in `geminiService` — is not a number anyone can defend when asked
 * "where does that come from?".
 *
 * The other half of the honesty is `unknown`. A rule we cannot evaluate because
 * the org has not given us the data is NOT a pass. Surfaces that render missing
 * data as green are how a checklist teaches an organization it is fine when
 * nobody has looked, and that is the specific failure this file's status
 * vocabulary is shaped to make impossible.
 */

/** Which body of rules an obligation comes from. Drives grouping, never scoring. */
export type ComplianceDomain =
  'filing' | 'governance' | 'financial-integrity' | 'restricted-funds' | 'verification';

/**
 * What we found. Five states, and the last two carry as much weight as the
 * first three.
 *
 * - `met`            the rule is satisfied and the evidence below says why
 * - `at_risk`        satisfied today, but a deadline or expiry is approaching
 * - `unmet`          a rule we can evaluate says it is not satisfied
 * - `unknown`        we do not hold the data to judge. Not a pass, not a fail
 * - `not_applicable` the rule does not bind this organization
 */
export type ObligationStatus = 'met' | 'at_risk' | 'unmet' | 'unknown' | 'not_applicable';

/**
 * How much an unmet obligation costs. `critical` is reserved for the ones that
 * end the organization's exempt status or its ability to operate, not for the
 * ones that are merely urgent.
 */
export type FindingSeverity = 'critical' | 'high' | 'medium' | 'low';

/**
 * The rule a finding rests on, cited so the reader can check us. This is the
 * field that separates an obligation from an opinion: if a claim cannot name
 * the authority that requires it, it does not belong in this engine.
 *
 * `url` is null when no stable public page states the rule. It is never a
 * search link or a plausible-looking guess.
 */
export type Authority = {
  /** e.g. "IRC 6033(j)" or "Form 990, Part VI, Line 12a" or "FASB ASC 958-205-45". */
  citation: string;
  /** What the authority requires, one sentence, in the organization's language. */
  requirement: string;
  /** A public page stating the rule, or null when none exists. */
  url: string | null;
};

/**
 * A surface in the workspace a reader can open to see the same thing we read.
 * Named rather than routed: this module stays pure, and the consumer decides
 * what opening a source looks like.
 */
export type EvidenceSource =
  'financials' | 'grants' | 'team' | 'settings' | 'verification' | 'programs' | 'donors';

/** One thing we read, named so the reader can go look at it themselves. */
export type Evidence = {
  label: string;
  /** Already formatted for display. The engine owns its own formatting. */
  value: string;
  source: EvidenceSource | null;
};

/**
 * The door that closes an obligation, named rather than rendered — the same
 * shape `taxFilingChecklist` uses for `connect-source`, for the same reason:
 * the model stays a pure data function with unit tests, and the consumer
 * decides what the affordance looks like.
 */
export type RemedyAction =
  | 'connect-source'
  | 'code-spend'
  | 'record-policy'
  | 'attach-evidence'
  | 'review-allocation'
  | 'reclassify-fund'
  | 'release-restriction'
  | 'verify-organization'
  | 'record-filing'
  | 'review-board';

export type Remedy = {
  action: RemedyAction;
  /** Imperative, specific, and about this organization. Never generic advice. */
  label: string;
  /** A workspace tab id the action opens, or null when the action is off-surface. */
  target: string | null;
};

/** One evaluated rule. */
export type Obligation = {
  id: string;
  domain: ComplianceDomain;
  title: string;
  status: ObligationStatus;
  /** Set only for `unmet` and `at_risk`. Null everywhere else. */
  severity: FindingSeverity | null;
  /** What we found, stated plainly. Never hedged, never advice. */
  finding: string;
  authority: Authority;
  /** What we read to reach the finding. Empty only when the status is unknown. */
  evidence: Evidence[];
  remedy: Remedy | null;
  /** ISO date this obligation comes due, when it has a date at all. */
  dueAt: string | null;
};

/**
 * What the engine returns.
 *
 * Deliberately carries NO 0-100 score. A single number is what a reader
 * remembers and what a funder repeats, so inventing one out of a weighted
 * average of unrelated rules would smuggle back exactly the unfounded verdict
 * this engine exists to replace. Counts and coverage say the same thing without
 * pretending to a precision we do not have: "3 unmet, 2 at risk, 4 we could not
 * judge" is both more useful and true.
 */
export type CompliancePosture = {
  obligations: Obligation[];
  counts: Record<ObligationStatus, number>;
  /**
   * How much of the rule set we could actually judge. `judged` counts every
   * obligation that is not `unknown`; `total` excludes `not_applicable`, because
   * a rule that does not bind this organization is not a gap in our reading.
   */
  coverage: { judged: number; total: number; ratio: number };
  /** The worst severity among unmet obligations, or null when none are unmet. */
  headlineSeverity: FindingSeverity | null;
  evaluatedAt: string;
};
