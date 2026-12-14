/**
 * Bilateral Disbursement & Obligation Release Verifier (`evaluateDisbursementRelease`).
 *
 * Evaluates corporate CSR payout batches against `corporate_csr_policies`
 * and foundation grant tranches against `foundation_grant_tranches`, together
 * with an immutable `VettingReceipt` and `US-FED` / `US-CA` jurisdiction pack
 * clause citations.
 *
 * Pure deterministic evaluator + optional port-injected reader wrappers.
 * Zero I/O, zero `any`, zero em dashes.
 */

import { isIsoDate, type IsoDate } from '../jurisdiction/packs/packTypes.ts';
import {
  canonicalJson,
  collectJurisdictionClauseCitations,
  sha256Hex,
} from './entityStandingVerifier.ts';
import {
  type ClearinghousePolicyReaderPort,
  type CorporatePayoutBatchStatus,
  type CsrPayoutReleaseEvaluationInput,
  deepFreeze,
  type DisbursementReleaseDecision,
  type DisbursementReleaseInput,
  type DisbursementReleaseVerdict,
  type DisbursementRuleId,
  type EmployeeCsrAllocationItem,
  type FoundationGrantTrancheStatus,
  type FoundationTrancheReleaseEvaluationInput,
  type StandingBlockingReason,
  type TrancheReleaseCondition,
  type VettingReceipt,
} from './types.ts';

const RELEASABLE_CSR_BATCH_STATUSES: ReadonlySet<CorporatePayoutBatchStatus> = new Set([
  'draft',
  'staged',
  'approved',
]);

const RELEASABLE_TRANCHE_STATUSES: ReadonlySet<FoundationGrantTrancheStatus> = new Set([
  'scheduled',
  'pending_conditions',
  'ready_for_release',
]);

const WRITTEN_ACK_THRESHOLD_CENTS = 25_000;

interface ParsedConditionsOutcome {
  readonly malformed: boolean;
  readonly conditions: readonly TrancheReleaseCondition[];
  readonly unmetConditionIds: readonly string[];
}

/**
 * Deterministically validates `foundation_grant_tranches.release_conditions` JSONB.
 * Accepts either a JSON array of condition objects or `{ conditions: [...] }`.
 * Fails closed (`malformed: true`) on non-object shapes or missing boolean `satisfied`.
 */
export function parseTrancheReleaseConditions(raw: unknown): ParsedConditionsOutcome {
  let candidateList: unknown = raw;
  if (
    raw !== null &&
    typeof raw === 'object' &&
    !Array.isArray(raw) &&
    'conditions' in (raw as Record<string, unknown>)
  ) {
    candidateList = (raw as Record<string, unknown>).conditions;
  }

  if (!Array.isArray(candidateList)) {
    return { malformed: true, conditions: [], unmetConditionIds: [] };
  }

  const parsed: TrancheReleaseCondition[] = [];
  const unmet: string[] = [];

  for (const item of candidateList) {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return { malformed: true, conditions: [], unmetConditionIds: [] };
    }
    const rec = item as Record<string, unknown>;
    const id = typeof rec.id === 'string' ? rec.id.trim() : '';
    if (id.length === 0 || typeof rec.satisfied !== 'boolean') {
      return { malformed: true, conditions: [], unmetConditionIds: [] };
    }
    if (rec.required !== undefined && typeof rec.required !== 'boolean') {
      return { malformed: true, conditions: [], unmetConditionIds: [] };
    }
    const required = rec.required ?? true;
    const condition: TrancheReleaseCondition = {
      id,
      label: typeof rec.label === 'string' ? rec.label : undefined,
      kind: typeof rec.kind === 'string' ? rec.kind : undefined,
      required,
      satisfied: rec.satisfied,
      satisfiedAt: typeof rec.satisfiedAt === 'string' ? rec.satisfiedAt : null,
      verifiedBy: typeof rec.verifiedBy === 'string' ? rec.verifiedBy : null,
    };
    parsed.push(condition);
    if (required && !condition.satisfied && !unmet.includes(id)) {
      unmet.push(id);
    }
  }

  return {
    malformed: false,
    conditions: parsed,
    unmetConditionIds: unmet,
  };
}

function resolveAsOfDate(explicitAsOf: string | undefined, checkedAt: string): IsoDate {
  if (explicitAsOf && isIsoDate(explicitAsOf)) {
    return explicitAsOf;
  }
  const fromChecked = checkedAt.slice(0, 10);
  return isIsoDate(fromChecked) ? fromChecked : '1970-01-01';
}

function verifyStandingForRelease(
  receipt: VettingReceipt,
  requireCaAb488: boolean,
  blockingRules: DisbursementRuleId[],
  passedRules: DisbursementRuleId[],
): readonly StandingBlockingReason[] {
  const reasons: StandingBlockingReason[] = [...receipt.blockingReasons];

  if (
    receipt.checks.irsBmfPub78.effectiveStatus !== 'active_501c3' ||
    !receipt.checks.irsBmfPub78.fresh ||
    !receipt.checks.irsBmfPub78.eligible
  ) {
    blockingRules.push('RULE_IRS_ACTIVE_501C3_REQUIRED');
  }

  if (
    receipt.checks.ofacSdn.effectiveStatus !== 'clear' ||
    !receipt.checks.ofacSdn.fresh ||
    !receipt.checks.ofacSdn.eligible
  ) {
    blockingRules.push('RULE_OFAC_CLEAR_REQUIRED');
  }

  const mustEnforceCa = requireCaAb488 || receipt.entityState === 'CA';
  if (mustEnforceCa) {
    const ca = receipt.checks.caAb488;
    const validNonCaExemption =
      ca.effectiveStatus === 'not_applicable_non_ca' &&
      ca.fresh &&
      ca.eligible &&
      receipt.entityState !== null &&
      receipt.entityState !== 'CA';
    const validCaCurrent = ca.effectiveStatus === 'current' && ca.fresh && ca.eligible;
    if (!validCaCurrent && !validNonCaExemption) {
      blockingRules.push('RULE_CA_AB488_VERIFIED_REQUIRED');
      if (ca.effectiveStatus === 'unknown' && !reasons.includes('CA_AB488_UNKNOWN_FAIL_CLOSED')) {
        reasons.push('CA_AB488_UNKNOWN_FAIL_CLOSED');
      }
      if (ca.effectiveStatus === 'missing' && !reasons.includes('CA_AB488_EVIDENCE_MISSING')) {
        reasons.push('CA_AB488_EVIDENCE_MISSING');
      }
    }
  }

  if (!receipt.overallEligible || blockingRules.length > 0) {
    if (!blockingRules.includes('RULE_STANDING_VETTING_BLOCKED')) {
      blockingRules.unshift('RULE_STANDING_VETTING_BLOCKED');
    }
  } else {
    passedRules.push('RULE_STANDING_VETTING_PASSED');
  }

  return reasons;
}

function evaluateEmployeeCaps(
  allocations: readonly EmployeeCsrAllocationItem[] | undefined,
  perEmployeeCapCents: number,
): { readonly validAmounts: boolean; readonly exceedingEmployeeIds: readonly string[] } {
  if (!allocations || allocations.length === 0) {
    return { validAmounts: true, exceedingEmployeeIds: [] };
  }
  const totalsByEmployee = new Map<string, number>();
  for (const item of allocations) {
    const empId = item.employeeId.trim();
    const prior = item.priorDeployedThisYearCents ?? 0;
    if (
      empId.length === 0 ||
      !Number.isSafeInteger(item.amountCents) ||
      item.amountCents <= 0 ||
      !Number.isSafeInteger(prior) ||
      prior < 0
    ) {
      return { validAmounts: false, exceedingEmployeeIds: [] };
    }
    const existing = totalsByEmployee.get(empId) ?? prior;
    totalsByEmployee.set(empId, existing + item.amountCents);
  }

  if (perEmployeeCapCents <= 0) {
    return { validAmounts: true, exceedingEmployeeIds: [] };
  }

  const exceeding: string[] = [];
  for (const [empId, cumulativeCents] of totalsByEmployee.entries()) {
    if (cumulativeCents > perEmployeeCapCents) {
      exceeding.push(empId);
    }
  }
  exceeding.sort();
  return { validAmounts: true, exceedingEmployeeIds: exceeding };
}

function evaluateCsrRelease(input: CsrPayoutReleaseEvaluationInput): DisbursementReleaseDecision {
  const blockingRuleIds: DisbursementRuleId[] = [];
  const passedRuleIds: DisbursementRuleId[] = [];
  const addBlocking = (rule: DisbursementRuleId): void => {
    if (!blockingRuleIds.includes(rule)) blockingRuleIds.push(rule);
  };
  const addPassed = (rule: DisbursementRuleId): void => {
    if (!passedRuleIds.includes(rule)) passedRuleIds.push(rule);
  };

  if (!Number.isSafeInteger(input.amountCents) || input.amountCents <= 0) {
    addBlocking('RULE_AMOUNT_INVALID');
  } else {
    addPassed('RULE_AMOUNT_POSITIVE_INTEGER');
  }

  if (input.batchStatus !== undefined && !RELEASABLE_CSR_BATCH_STATUSES.has(input.batchStatus)) {
    addBlocking('RULE_CSR_BATCH_STATUS_BLOCKED');
  } else {
    addPassed('RULE_CSR_BATCH_STATUS_RELEASABLE');
  }

  const policy = input.policy && !input.policy.deleted_at ? input.policy : null;
  if (!policy) {
    addBlocking('RULE_CSR_POLICY_MISSING');
  } else {
    addPassed('RULE_CSR_POLICY_ACTIVE');
  }

  const requireCaAb488 = policy ? policy.require_ca_ab488_verified : true;
  const standingBlockingReasons = verifyStandingForRelease(
    input.standingReceipt,
    requireCaAb488,
    blockingRuleIds,
    passedRuleIds,
  );

  let remainingPoolCentsAfterRelease: number | null = null;
  let exceedingEmployeeIds: readonly string[] = [];

  if (policy) {
    const validPoolNumbers =
      Number.isSafeInteger(policy.annual_pool_cents) &&
      Number.isSafeInteger(policy.deployed_cents) &&
      policy.annual_pool_cents >= 0 &&
      policy.deployed_cents >= 0;
    const projectedDeployed = policy.deployed_cents + Math.max(0, input.amountCents);

    if (
      !validPoolNumbers ||
      policy.annual_pool_cents <= 0 ||
      projectedDeployed > policy.annual_pool_cents
    ) {
      addBlocking('RULE_CSR_ANNUAL_POOL_EXCEEDED');
    } else {
      addPassed('RULE_CSR_ANNUAL_POOL_WITHIN_LIMIT');
      remainingPoolCentsAfterRelease = policy.annual_pool_cents - projectedDeployed;
    }

    const capCheck = evaluateEmployeeCaps(input.employeeAllocations, policy.per_employee_cap_cents);
    if (!capCheck.validAmounts) {
      addBlocking('RULE_AMOUNT_INVALID');
    } else if (capCheck.exceedingEmployeeIds.length > 0) {
      exceedingEmployeeIds = capCheck.exceedingEmployeeIds;
      addBlocking('RULE_CSR_PER_EMPLOYEE_CAP_EXCEEDED');
    } else if (input.employeeAllocations && input.employeeAllocations.length > 0) {
      addPassed('RULE_CSR_PER_EMPLOYEE_CAP_WITHIN_LIMIT');
    }
  }

  let verdict: DisbursementReleaseVerdict = 'blocked_by_policy';
  if (blockingRuleIds.length === 0 && policy) {
    const autoAllowed = input.allowAutoCeiling ?? true;
    const teamGrant = input.isTeamGrant ?? true;
    if (
      autoAllowed &&
      teamGrant &&
      policy.team_grant_auto_limit_cents > 0 &&
      input.amountCents <= policy.team_grant_auto_limit_cents
    ) {
      verdict = 'eligible_within_auto_ceiling';
      addPassed('RULE_CSR_AUTO_CEILING_QUALIFIED');
    } else {
      verdict = 'eligible_for_human_approval';
      addPassed('RULE_CSR_HUMAN_APPROVAL_REQUIRED');
    }
  }

  const asOfDate = resolveAsOfDate(input.asOfDate, input.standingReceipt.checkedAt);
  const jurisdictionCitations = collectJurisdictionClauseCitations({
    asOfDate,
    includeCalifornia: requireCaAb488 || input.standingReceipt.entityState === 'CA',
    includeWrittenAcknowledgmentClause: input.amountCents >= WRITTEN_ACK_THRESHOLD_CENTS,
  });

  const ruleIds: DisbursementRuleId[] = [...blockingRuleIds, ...passedRuleIds];
  const decisionDigestSha256 = sha256Hex(
    canonicalJson({
      amountCents: input.amountCents,
      batchId: input.batchId,
      batchReference: input.batchReference,
      blockingRuleIds,
      corporatePrincipalId: input.corporatePrincipalId,
      exceedingEmployeeIds,
      kind: input.kind,
      nonprofitId: input.nonprofitId,
      passedRuleIds,
      remainingPoolCentsAfterRelease,
      standingDigest: input.standingReceipt.evidenceDigestSha256,
      verdict,
    }),
  );

  return deepFreeze({
    kind: 'csr_payout_batch',
    targetId: input.batchId,
    nonprofitId: input.nonprofitId,
    amountCents: input.amountCents,
    verdict,
    ruleIds,
    blockingRuleIds,
    passedRuleIds,
    standingBlockingReasons,
    unmetConditionIds: [],
    exceedingEmployeeIds,
    remainingPoolCentsAfterRelease,
    jurisdictionCitations,
    checkedAt: input.standingReceipt.checkedAt,
    decisionDigestSha256,
  });
}

function evaluateTrancheRelease(
  input: FoundationTrancheReleaseEvaluationInput,
): DisbursementReleaseDecision {
  const blockingRuleIds: DisbursementRuleId[] = [];
  const passedRuleIds: DisbursementRuleId[] = [];
  const addBlocking = (rule: DisbursementRuleId): void => {
    if (!blockingRuleIds.includes(rule)) blockingRuleIds.push(rule);
  };
  const addPassed = (rule: DisbursementRuleId): void => {
    if (!passedRuleIds.includes(rule)) passedRuleIds.push(rule);
  };

  const { tranche } = input;
  if (!Number.isSafeInteger(tranche.amount_cents) || tranche.amount_cents <= 0) {
    addBlocking('RULE_AMOUNT_INVALID');
  } else {
    addPassed('RULE_AMOUNT_POSITIVE_INTEGER');
  }

  if (tranche.deleted_at || !RELEASABLE_TRANCHE_STATUSES.has(tranche.status)) {
    addBlocking('RULE_TRANCHE_STATUS_BLOCKED');
  } else {
    addPassed('RULE_TRANCHE_STATUS_RELEASABLE');
  }

  const requireCaAb488 =
    input.requireCaAb488Verified ?? input.standingReceipt.requireCaAb488Verified;
  const standingBlockingReasons = verifyStandingForRelease(
    input.standingReceipt,
    requireCaAb488,
    blockingRuleIds,
    passedRuleIds,
  );

  const parsedConditions = parseTrancheReleaseConditions(tranche.release_conditions);
  if (parsedConditions.malformed) {
    addBlocking('RULE_TRANCHE_CONDITIONS_MALFORMED');
  } else if (parsedConditions.unmetConditionIds.length > 0) {
    addBlocking('RULE_TRANCHE_CONDITIONS_UNMET');
  } else {
    addPassed('RULE_TRANCHE_CONDITIONS_SATISFIED');
  }

  let remainingPoolCentsAfterRelease: number | null = null;
  if (input.awardAmountCents !== undefined && input.awardAmountCents !== null) {
    const awardDisbursed = input.awardDisbursedCents ?? 0;
    const validAwardCeiling =
      Number.isSafeInteger(input.awardAmountCents) &&
      input.awardAmountCents > 0 &&
      Number.isSafeInteger(awardDisbursed) &&
      awardDisbursed >= 0;
    const projectedAwardDisbursed = awardDisbursed + Math.max(0, tranche.amount_cents);
    if (!validAwardCeiling || projectedAwardDisbursed > input.awardAmountCents) {
      addBlocking('RULE_TRANCHE_AWARD_CEILING_EXCEEDED');
    } else {
      addPassed('RULE_TRANCHE_AWARD_CEILING_WITHIN_LIMIT');
      remainingPoolCentsAfterRelease = input.awardAmountCents - projectedAwardDisbursed;
    }
  }

  let verdict: DisbursementReleaseVerdict = 'blocked_by_policy';
  if (blockingRuleIds.length === 0) {
    if (
      typeof input.autoReleaseLimitCents === 'number' &&
      Number.isSafeInteger(input.autoReleaseLimitCents) &&
      input.autoReleaseLimitCents > 0 &&
      tranche.amount_cents <= input.autoReleaseLimitCents
    ) {
      verdict = 'eligible_within_auto_ceiling';
      addPassed('RULE_TRANCHE_AUTO_CEILING_QUALIFIED');
    } else {
      verdict = 'eligible_for_human_approval';
      addPassed('RULE_TRANCHE_HUMAN_APPROVAL_REQUIRED');
    }
  }

  const asOfDate = resolveAsOfDate(input.asOfDate, input.standingReceipt.checkedAt);
  const jurisdictionCitations = collectJurisdictionClauseCitations({
    asOfDate,
    includeCalifornia: requireCaAb488 || input.standingReceipt.entityState === 'CA',
    includeWrittenAcknowledgmentClause: tranche.amount_cents >= WRITTEN_ACK_THRESHOLD_CENTS,
  });

  const ruleIds: DisbursementRuleId[] = [...blockingRuleIds, ...passedRuleIds];
  const decisionDigestSha256 = sha256Hex(
    canonicalJson({
      amountCents: tranche.amount_cents,
      awardId: tranche.award_id,
      blockingRuleIds,
      kind: input.kind,
      nonprofitId: tranche.nonprofit_id,
      passedRuleIds,
      remainingPoolCentsAfterRelease,
      standingDigest: input.standingReceipt.evidenceDigestSha256,
      trancheId: tranche.id,
      unmetConditionIds: parsedConditions.unmetConditionIds,
      verdict,
    }),
  );

  return deepFreeze({
    kind: 'foundation_grant_tranche',
    targetId: tranche.id,
    nonprofitId: tranche.nonprofit_id,
    amountCents: tranche.amount_cents,
    verdict,
    ruleIds,
    blockingRuleIds,
    passedRuleIds,
    standingBlockingReasons,
    unmetConditionIds: parsedConditions.unmetConditionIds,
    exceedingEmployeeIds: [],
    remainingPoolCentsAfterRelease,
    jurisdictionCitations,
    checkedAt: input.standingReceipt.checkedAt,
    decisionDigestSha256,
  });
}

/**
 * Pure deterministic disbursement and obligation release evaluator.
 */
export function evaluateDisbursementRelease(
  input: DisbursementReleaseInput,
): DisbursementReleaseDecision {
  if (input.kind === 'csr_payout_batch') {
    return evaluateCsrRelease(input);
  }
  return evaluateTrancheRelease(input);
}

/**
 * Port-injected reader helper for corporate CSR payout release evaluation.
 */
export async function evaluateCsrPayoutReleaseWithPort(
  port: ClearinghousePolicyReaderPort,
  params: Omit<CsrPayoutReleaseEvaluationInput, 'kind' | 'policy'>,
): Promise<DisbursementReleaseDecision> {
  const policy = await port.getCorporateCsrPolicy(params.corporatePrincipalId);
  return evaluateDisbursementRelease({
    ...params,
    kind: 'csr_payout_batch',
    policy,
  });
}
