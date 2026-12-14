/**
 * Public barrel for the deterministic clearinghouse verifier
 * (`supabase/functions/_shared/clearinghouseVerifier/`).
 *
 * Zero I/O, zero `any`, zero em dashes.
 */

export {
  canonicalJson,
  collectJurisdictionClauseCitations,
  DEFAULT_CA_AB488_MAX_AGE_MS,
  DEFAULT_IRS_MAX_AGE_MS,
  DEFAULT_MAX_FUTURE_SKEW_MS,
  DEFAULT_OFAC_MAX_AGE_MS,
  evaluatePrincipalStanding,
  normalizeEin9,
  sha256Hex,
} from './entityStandingVerifier.ts';

export {
  evaluateCsrPayoutReleaseWithPort,
  evaluateDisbursementRelease,
  parseTrancheReleaseConditions,
} from './policyReleaseVerifier.ts';

export {
  type CaAb488CheckVerdict,
  type CaAb488EvidenceInput,
  type CaAb488Status,
  type ClearinghouseJurisdictionCitation,
  type ClearinghousePolicyReaderPort,
  type CorporateCsrPolicyRecord,
  type CorporatePayoutBatchStatus,
  type CsrPayoutReleaseEvaluationInput,
  deepFreeze,
  type DisbursementReleaseDecision,
  type DisbursementReleaseInput,
  type DisbursementReleaseVerdict,
  type DisbursementRuleId,
  type EmployeeCsrAllocationItem,
  type EvaluatePrincipalStandingInput,
  type FoundationGrantTrancheRecord,
  type FoundationGrantTrancheStatus,
  type FoundationTrancheReleaseEvaluationInput,
  type IrsBmfEvidenceInput,
  type IrsBmfStatus,
  type IrsCheckVerdict,
  type OfacCheckVerdict,
  type OfacScreenEvidenceInput,
  type OfacScreenStatus,
  type StandingBlockingReason,
  type StandingFreshnessTtlConfig,
  type TrancheReleaseCondition,
  type VettingReceipt,
} from './types.ts';
