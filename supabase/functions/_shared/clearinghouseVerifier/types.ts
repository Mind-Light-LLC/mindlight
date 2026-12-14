/**
 * Types and port contracts for the deterministic clearinghouse verifier
 * (`supabase/functions/_shared/clearinghouseVerifier/`).
 *
 * Pure types and runtime immutability helpers. Zero I/O, zero `any`, zero em dashes.
 */

export type IrsBmfStatus = 'active_501c3' | 'revoked' | 'unlisted' | 'ein_mismatch';

export type CaAb488Status =
  'current' | 'delinquent' | 'suspended' | 'not_applicable_non_ca' | 'unknown';

export type OfacScreenStatus = 'clear' | 'potential_match' | 'expired_screen';

export type StandingBlockingReason =
  | 'EVALUATED_AT_INVALID'
  | 'PRINCIPAL_EIN_INVALID'
  | 'IRS_EVIDENCE_MISSING'
  | 'IRS_EVIDENCE_STALE'
  | 'IRS_EIN_MISMATCH'
  | 'IRS_STATUS_REVOKED'
  | 'IRS_STATUS_UNLISTED'
  | 'CA_AB488_EVIDENCE_MISSING'
  | 'CA_AB488_EVIDENCE_STALE'
  | 'CA_AB488_DELINQUENT'
  | 'CA_AB488_SUSPENDED'
  | 'CA_AB488_UNKNOWN_FAIL_CLOSED'
  | 'CA_AB488_NON_CA_EXEMPTION_INVALID'
  | 'OFAC_EVIDENCE_MISSING'
  | 'OFAC_SCREEN_EXPIRED'
  | 'OFAC_POTENTIAL_MATCH';

export interface IrsBmfEvidenceInput {
  readonly status: IrsBmfStatus;
  readonly observedAt: string;
  readonly reportedEin?: string | null;
  readonly subsectionCode?: string | null;
  readonly deductibilityCode?: string | null;
  readonly expiresAt?: string | null;
  readonly sourceRef?: string | null;
}

export interface CaAb488EvidenceInput {
  readonly status: CaAb488Status;
  readonly observedAt: string;
  readonly rctNumber?: string | null;
  readonly reportedState?: string | null;
  readonly expiresAt?: string | null;
  readonly sourceRef?: string | null;
}

export interface OfacScreenEvidenceInput {
  readonly status: OfacScreenStatus;
  readonly observedAt: string;
  readonly matchedEntNum?: string | null;
  readonly matchedProgram?: string | null;
  readonly expiresAt?: string | null;
  readonly sourceRef?: string | null;
}

export interface StandingFreshnessTtlConfig {
  /** Maximum allowed age in milliseconds for IRS BMF / Pub 78 evidence. Default: 30 days. */
  readonly irsMaxAgeMs?: number;
  /** Maximum allowed age in milliseconds for CA AG AB 488 evidence. Default: 14 days. */
  readonly caAb488MaxAgeMs?: number;
  /** Maximum allowed age in milliseconds for OFAC SDN screening evidence. Default: 7 days. */
  readonly ofacMaxAgeMs?: number;
  /** Maximum tolerated positive clock skew in milliseconds. Default: 5 minutes. */
  readonly maxFutureSkewMs?: number;
}

export interface EvaluatePrincipalStandingInput {
  readonly principalId: string;
  readonly expectedEin: string | null;
  /** Two-letter US state or territory code (for example 'CA', 'NY'), if established. */
  readonly entityState?: string | null;
  /** Deterministic reference clock as an ISO-8601 timestamp. */
  readonly evaluatedAt: string;
  /** When true (default), `unknown` CA AB 488 status fails closed. */
  readonly requireCaAb488Verified?: boolean;
  /** When true (default), disbursement gating is active so missing/unknown standing fails closed. */
  readonly disbursementGatingActive?: boolean;
  readonly irsBmf: IrsBmfEvidenceInput | null;
  readonly caAb488: CaAb488EvidenceInput | null;
  readonly ofacSdn: OfacScreenEvidenceInput | null;
  readonly ttl?: StandingFreshnessTtlConfig;
}

export interface IrsCheckVerdict {
  readonly status: IrsBmfStatus | null;
  readonly effectiveStatus: IrsBmfStatus | 'stale' | 'missing';
  readonly eligible: boolean;
  readonly fresh: boolean;
  readonly ageMs: number | null;
  readonly maxAgeMs: number;
  readonly normalizedReportedEin: string | null;
  readonly observedAt: string | null;
  readonly sourceRef: string | null;
  readonly blockingReason: StandingBlockingReason | null;
}

export interface CaAb488CheckVerdict {
  readonly status: CaAb488Status | null;
  readonly effectiveStatus: CaAb488Status | 'stale' | 'missing';
  readonly eligible: boolean;
  readonly fresh: boolean;
  readonly ageMs: number | null;
  readonly maxAgeMs: number;
  readonly rctNumber: string | null;
  readonly observedAt: string | null;
  readonly sourceRef: string | null;
  readonly blockingReason: StandingBlockingReason | null;
}

export interface OfacCheckVerdict {
  readonly status: OfacScreenStatus | null;
  readonly effectiveStatus: OfacScreenStatus | 'missing';
  readonly eligible: boolean;
  readonly fresh: boolean;
  readonly ageMs: number | null;
  readonly maxAgeMs: number;
  readonly matchedEntNum: string | null;
  readonly observedAt: string | null;
  readonly sourceRef: string | null;
  readonly blockingReason: StandingBlockingReason | null;
}

export interface ClearinghouseJurisdictionCitation {
  readonly jurisdictionCode: 'US-FED' | 'US-CA';
  readonly packCode: 'US' | 'US-CA';
  readonly clauseRef: string;
  readonly citation: string;
  readonly requirement: string;
  readonly url: string | null;
  readonly freshness: string;
}

export interface VettingReceipt {
  readonly principalId: string;
  readonly normalizedEin: string | null;
  readonly entityState: string | null;
  readonly overallEligible: boolean;
  readonly blockingReasons: readonly StandingBlockingReason[];
  readonly checkedAt: string;
  readonly evidenceDigestSha256: string;
  readonly requireCaAb488Verified: boolean;
  readonly disbursementGatingActive: boolean;
  readonly checks: {
    readonly irsBmfPub78: IrsCheckVerdict;
    readonly caAb488: CaAb488CheckVerdict;
    readonly ofacSdn: OfacCheckVerdict;
  };
  readonly jurisdictionCitations: readonly ClearinghouseJurisdictionCitation[];
}

export type DisbursementReleaseVerdict =
  'eligible_for_human_approval' | 'eligible_within_auto_ceiling' | 'blocked_by_policy';

export type DisbursementRuleId =
  | 'RULE_AMOUNT_POSITIVE_INTEGER'
  | 'RULE_AMOUNT_INVALID'
  | 'RULE_STANDING_VETTING_PASSED'
  | 'RULE_STANDING_VETTING_BLOCKED'
  | 'RULE_IRS_ACTIVE_501C3_REQUIRED'
  | 'RULE_OFAC_CLEAR_REQUIRED'
  | 'RULE_CA_AB488_VERIFIED_REQUIRED'
  | 'RULE_CSR_POLICY_MISSING'
  | 'RULE_CSR_POLICY_ACTIVE'
  | 'RULE_CSR_BATCH_STATUS_RELEASABLE'
  | 'RULE_CSR_BATCH_STATUS_BLOCKED'
  | 'RULE_CSR_ANNUAL_POOL_WITHIN_LIMIT'
  | 'RULE_CSR_ANNUAL_POOL_EXCEEDED'
  | 'RULE_CSR_PER_EMPLOYEE_CAP_WITHIN_LIMIT'
  | 'RULE_CSR_PER_EMPLOYEE_CAP_EXCEEDED'
  | 'RULE_CSR_AUTO_CEILING_QUALIFIED'
  | 'RULE_CSR_HUMAN_APPROVAL_REQUIRED'
  | 'RULE_TRANCHE_STATUS_RELEASABLE'
  | 'RULE_TRANCHE_STATUS_BLOCKED'
  | 'RULE_TRANCHE_CONDITIONS_SATISFIED'
  | 'RULE_TRANCHE_CONDITIONS_UNMET'
  | 'RULE_TRANCHE_CONDITIONS_MALFORMED'
  | 'RULE_TRANCHE_AWARD_CEILING_WITHIN_LIMIT'
  | 'RULE_TRANCHE_AWARD_CEILING_EXCEEDED'
  | 'RULE_TRANCHE_AUTO_CEILING_QUALIFIED'
  | 'RULE_TRANCHE_HUMAN_APPROVAL_REQUIRED';

/** Mirrors `public.corporate_csr_policies` live columns. */
export interface CorporateCsrPolicyRecord {
  readonly id?: string;
  readonly principal_id: string;
  readonly annual_pool_cents: number;
  readonly deployed_cents: number;
  readonly match_ratio?: number;
  readonly per_employee_cap_cents: number;
  readonly team_grant_auto_limit_cents: number;
  readonly require_ca_ab488_verified: boolean;
  readonly deleted_at?: string | null;
}

export type CorporatePayoutBatchStatus =
  'draft' | 'staged' | 'approved' | 'submitted' | 'settled' | 'failed' | 'cancelled';

export interface EmployeeCsrAllocationItem {
  readonly employeeId: string;
  readonly amountCents: number;
  readonly priorDeployedThisYearCents?: number;
}

export interface CsrPayoutReleaseEvaluationInput {
  readonly kind: 'csr_payout_batch';
  readonly batchId: string;
  readonly batchReference: string;
  readonly corporatePrincipalId: string;
  readonly nonprofitId: string;
  readonly amountCents: number;
  readonly batchStatus?: CorporatePayoutBatchStatus;
  readonly isTeamGrant?: boolean;
  readonly allowAutoCeiling?: boolean;
  readonly employeeAllocations?: readonly EmployeeCsrAllocationItem[];
  readonly policy: CorporateCsrPolicyRecord | null;
  readonly standingReceipt: VettingReceipt;
  readonly asOfDate?: string;
}

export type FoundationGrantTrancheStatus =
  | 'scheduled'
  | 'pending_conditions'
  | 'ready_for_release'
  | 'disbursed'
  | 'reconciled'
  | 'held'
  | 'cancelled';

export interface TrancheReleaseCondition {
  readonly id: string;
  readonly label?: string;
  readonly kind?: string;
  readonly required?: boolean;
  readonly satisfied: boolean;
  readonly satisfiedAt?: string | null;
  readonly verifiedBy?: string | null;
}

/** Mirrors `public.foundation_grant_tranches` live columns. */
export interface FoundationGrantTrancheRecord {
  readonly id: string;
  readonly award_id: string;
  readonly foundation_principal_id: string;
  readonly nonprofit_id: string;
  readonly tranche_number: number;
  readonly amount_cents: number;
  readonly scheduled_date: string;
  readonly status: FoundationGrantTrancheStatus;
  readonly release_conditions: unknown;
  readonly deleted_at?: string | null;
}

export interface FoundationTrancheReleaseEvaluationInput {
  readonly kind: 'foundation_grant_tranche';
  readonly tranche: FoundationGrantTrancheRecord;
  readonly standingReceipt: VettingReceipt;
  readonly requireCaAb488Verified?: boolean;
  readonly awardAmountCents?: number | null;
  readonly awardDisbursedCents?: number | null;
  readonly autoReleaseLimitCents?: number | null;
  readonly asOfDate?: string;
}

export type DisbursementReleaseInput =
  CsrPayoutReleaseEvaluationInput | FoundationTrancheReleaseEvaluationInput;

export interface DisbursementReleaseDecision {
  readonly kind: 'csr_payout_batch' | 'foundation_grant_tranche';
  readonly targetId: string;
  readonly nonprofitId: string;
  readonly amountCents: number;
  readonly verdict: DisbursementReleaseVerdict;
  readonly ruleIds: readonly DisbursementRuleId[];
  readonly blockingRuleIds: readonly DisbursementRuleId[];
  readonly passedRuleIds: readonly DisbursementRuleId[];
  readonly standingBlockingReasons: readonly StandingBlockingReason[];
  readonly unmetConditionIds: readonly string[];
  readonly exceedingEmployeeIds: readonly string[];
  readonly remainingPoolCentsAfterRelease: number | null;
  readonly jurisdictionCitations: readonly ClearinghouseJurisdictionCitation[];
  readonly checkedAt: string;
  readonly decisionDigestSha256: string;
}

/** Optional port interface so callers can inject RLS-scoped readers without coupling evaluators to I/O. */
export interface ClearinghousePolicyReaderPort {
  getCorporateCsrPolicy(corporatePrincipalId: string): Promise<CorporateCsrPolicyRecord | null>;
  getFoundationGrantTranche(trancheId: string): Promise<FoundationGrantTrancheRecord | null>;
}

/** Recursively freezes plain objects and arrays to enforce runtime immutability. */
export function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      deepFreeze(item);
    }
    return Object.freeze(value);
  }
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    deepFreeze(record[key]);
  }
  return Object.freeze(value);
}
