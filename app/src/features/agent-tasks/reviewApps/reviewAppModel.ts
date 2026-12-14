import {
  bool,
  collectBags,
  formatCoalesceWindow,
  formatHashPrefix,
  formatPredicate,
  formatResidentInitials,
  formatShortDate,
  formatUsd,
  isBag,
  num,
  sanitizeIncomeBand,
  str,
  type Bag,
} from './reviewAppFormatters';

export { formatResidentInitials, formatShortDate, sanitizeIncomeBand };

/**
 * Pure domain review mini-app models for governed `phil_work_items` rows.
 *
 * Maps a work item's `capability_key`, `draft_action`, and `approval_route`
 * into one of four domain-specific review cards (or `null` for ordinary items):
 *   1. Eligibility Verification Review (`verification`)
 *   2. Proof-Locked Disbursement Review (`disbursement`)
 *   3. Case Action Review (`case_action`)
 *   4. Monitor / Widget Proposal Review (`monitor_proposal`)
 */

export type VerificationSource = 'bank' | 'payroll';

export interface VerificationReviewModel {
  kind: 'verification';
  residentLabel: string;
  incomeBand: string;
  householdSize: number | null;
  verificationSource: VerificationSource;
  goodThroughDate: string | null;
  receiptHashPrefix: string | null;
  confidentialCase: boolean;
}

export interface DisbursementReviewModel {
  kind: 'disbursement';
  payeeReference: string;
  amountLabel: string;
  fundSource: string;
  proofValid: boolean;
  dualApproverStatus: string;
}

export type ConfidentialityTier = 'standard' | 'confidential' | 'dv_protected';

export interface CaseActionReviewModel {
  kind: 'case_action';
  actionTypeLabel: string;
  summary: string;
  confidentialityTier: ConfidentialityTier;
  confidentialityBadge: string;
}

export type MonitorGovernanceLevel = 'Suggest' | 'Approve' | 'Auto';

export interface MonitorProposalReviewModel {
  kind: 'monitor_proposal';
  sourceStream: string;
  predicateSummary: string;
  coalesceWindow: string;
  ttlExpiryDate: string;
  governanceLevel: MonitorGovernanceLevel;
}

export type WorkItemDomainReview =
  | VerificationReviewModel
  | DisbursementReviewModel
  | CaseActionReviewModel
  | MonitorProposalReviewModel;

export const CONFIDENTIAL_WALLET_SUPPRESSED_BADGE = 'Confidential case: no Wallet pass issued';
export const PROOF_VALID_BADGE = 'Valid proof on record';
export const PROOF_BLOCKED_BADGE = 'Blocked: missing or expired proof';

function classifyDomainKind(
  keys: readonly string[],
  bags: readonly Bag[],
): WorkItemDomainReview['kind'] | null {
  const explicit = str(bags, 'reviewAppKind', 'review_app_kind', 'domainReviewKind');
  if (
    explicit === 'verification' ||
    explicit === 'disbursement' ||
    explicit === 'case_action' ||
    explicit === 'monitor_proposal'
  ) {
    return explicit;
  }
  const joined = keys.join(' ').toLowerCase();
  const isGrantContext = joined.includes('grant') || joined.includes('nofo');

  if (
    !isGrantContext &&
    (/eligibility[._-\s]*(verif|receipt|pass|approve|band|check)/.test(joined) ||
      /verif(y|ication)[._-\s]*(eligibility|income|receipt|review)/.test(joined) ||
      joined.includes('eligibility_receipt') ||
      joined.includes('resident_verification'))
  ) {
    return 'verification';
  }
  if (
    joined.includes('disbursement') ||
    joined.includes('assistance_request') ||
    joined.includes('assistance_payment') ||
    joined.includes('proof_locked_payment')
  ) {
    return 'disbursement';
  }
  if (
    /\bcase[._-\s]*(action|intake|stage|referral|update|enroll)/.test(joined) ||
    joined.includes('cross_program_referral') ||
    joined.includes('program_case_intake') ||
    joined.includes('case_referral')
  ) {
    return 'case_action';
  }
  if (
    /\b(monitor|widget)[._-\s]*(propos|create|install|standing|rule)/.test(joined) ||
    joined.includes('parameterized_monitor') ||
    joined.includes('standing_monitor')
  ) {
    return 'monitor_proposal';
  }
  return null;
}

function buildVerificationReview(bags: readonly Bag[]): VerificationReviewModel {
  const rawSource = (
    str(bags, 'verificationSource', 'verification_source', 'source') ?? 'bank'
  ).toLowerCase();
  const verificationSource: VerificationSource = rawSource.includes('payroll') ? 'payroll' : 'bank';
  const rawSize = num(bags, 'householdSize', 'household_size');
  const householdSize =
    rawSize !== null && rawSize >= 1 && rawSize <= 30 ? Math.round(rawSize) : null;
  const confidentialCase =
    bool(
      bags,
      'confidential',
      'confidentialCase',
      'confidential_case',
      'restricted',
      'householdRestricted',
      'household_restricted',
      'suppressWalletPass',
    ) ?? false;

  return {
    kind: 'verification',
    residentLabel: formatResidentInitials(bags),
    incomeBand: sanitizeIncomeBand(str(bags, 'incomeBand', 'income_band')),
    householdSize,
    verificationSource,
    goodThroughDate: formatShortDate(
      str(bags, 'goodThroughDate', 'good_through', 'expiresAt', 'expires_at'),
    ),
    receiptHashPrefix: formatHashPrefix(
      str(bags, 'receiptHash', 'receipt_hash', 'receiptHashPrefix', 'evidenceHash'),
    ),
    confidentialCase,
  };
}

function buildDisbursementReview(bags: readonly Bag[]): DisbursementReviewModel {
  const payee = str(bags, 'payeeName', 'payee_name', 'payee') ?? 'Designated payee';
  const residentRef = str(bags, 'residentReference', 'resident_reference', 'householdRef');
  const payeeReference = residentRef ? `${payee} (${residentRef})` : payee;
  const fund = str(bags, 'fundName', 'fund_name', 'fundSource', 'fund_source');
  const program = str(bags, 'programName', 'program_name');
  const fundSource = [fund, program].filter(Boolean).join(' / ') || 'Restricted assistance fund';

  const explicitProof = bool(bags, 'proofValid', 'proof_valid');
  const proofStatus = (
    str(bags, 'proofStatus', 'proof_status', 'receiptStatus') ?? ''
  ).toLowerCase();
  const hasReceiptId = Boolean(str(bags, 'receiptId', 'receipt_id'));
  const proofValid =
    explicitProof !== null
      ? explicitProof
      : ['missing', 'expired', 'revoked', 'invalid', 'blocked', 'none'].includes(proofStatus)
        ? false
        : ['valid', 'approved', 'verified'].includes(proofStatus) || hasReceiptId;

  const dualApproverStatus =
    str(bags, 'dualApproverStatus', 'dual_approver_status', 'secondApproverStatus') ??
    (bool(bags, 'secondApproverApproved', 'dualApprovalComplete')
      ? '2 of 2 approvals recorded'
      : 'Dual approval required (awaiting second approver)');

  return {
    kind: 'disbursement',
    payeeReference,
    amountLabel: formatUsd(bags),
    fundSource,
    proofValid,
    dualApproverStatus,
  };
}

function buildCaseActionReview(
  keys: readonly string[],
  bags: readonly Bag[],
): CaseActionReviewModel {
  const joined = keys.join(' ').toLowerCase();
  const actionTypeLabel =
    str(bags, 'actionTypeLabel', 'caseActionKind') ??
    (joined.includes('referral')
      ? 'Cross-program referral'
      : joined.includes('intake')
        ? 'Case intake'
        : joined.includes('stage')
          ? 'Stage progression'
          : 'Case action');

  const rawTier = (
    str(bags, 'confidentialityTier', 'confidentiality_tier', 'visibilityTier') ?? ''
  ).toLowerCase();
  const restrictedFlag = bool(bags, 'confidential', 'restricted') ?? false;
  const confidentialityTier: ConfidentialityTier =
    rawTier.includes('dv') || rawTier.includes('domestic')
      ? 'dv_protected'
      : rawTier.includes('confidential') || rawTier.includes('restricted') || restrictedFlag
        ? 'confidential'
        : 'standard';

  const confidentialityBadge =
    confidentialityTier === 'dv_protected'
      ? 'Confidentiality: DV protected'
      : confidentialityTier === 'confidential'
        ? 'Confidentiality: Restricted case'
        : 'Confidentiality: Standard team';

  const stageFrom = str(bags, 'fromStage', 'from_stage');
  const stageTo = str(bags, 'toStage', 'to_stage', 'stage');
  const targetProgram = str(bags, 'toProgram', 'to_program', 'targetProgram', 'programName');
  const fallbackSummary =
    stageFrom && stageTo
      ? `Advance stage from ${stageFrom} to ${stageTo}`
      : targetProgram
        ? `${actionTypeLabel} for ${targetProgram}`
        : `${actionTypeLabel} awaiting supervisor review`;

  return {
    kind: 'case_action',
    actionTypeLabel,
    summary:
      str(bags, 'summary', 'intakeSummary', 'referralSummary', 'stageSummary') ?? fallbackSummary,
    confidentialityTier,
    confidentialityBadge,
  };
}

function buildMonitorProposalReview(bags: readonly Bag[]): MonitorProposalReviewModel {
  const rawGov = (
    str(bags, 'governanceLevel', 'governance_level', 'authorityLevel', 'autonomyMode', 'mode') ??
    'approve'
  ).toLowerCase();
  const governanceLevel: MonitorGovernanceLevel =
    rawGov === 'suggest' ? 'Suggest' : rawGov === 'auto' ? 'Auto' : 'Approve';

  const ttlFormatted = formatShortDate(
    str(bags, 'ttlExpiresAt', 'ttl_expires_at', 'ttlExpiryDate', 'expiresAt', 'expires_at'),
  );
  const ttlDays = num(bags, 'ttlDays', 'ttl_days');
  const ttlExpiryDate =
    ttlFormatted ?? (ttlDays !== null ? `${Math.round(ttlDays)} days` : 'No expiry set');

  return {
    kind: 'monitor_proposal',
    sourceStream:
      str(bags, 'sourceStream', 'source_stream', 'stream', 'table') ?? 'workspace_events',
    predicateSummary: formatPredicate(bags),
    coalesceWindow: formatCoalesceWindow(bags),
    ttlExpiryDate,
    governanceLevel,
  };
}

export function parseWorkItemDomainReview(input: {
  capabilityKey?: string | null;
  draftAction?: unknown;
  approvalRoute?: unknown;
}): WorkItemDomainReview | null {
  const bags = collectBags(input.draftAction, input.approvalRoute);
  const actionKeys = [
    input.capabilityKey ?? '',
    str(bags, 'actionName', 'capabilityName', 'kind', 'type') ?? '',
    isBag(input.draftAction) &&
    isBag(input.draftAction.taskAction) &&
    typeof input.draftAction.taskAction.target === 'string'
      ? input.draftAction.taskAction.target
      : '',
  ].filter(Boolean);

  const kind = classifyDomainKind(actionKeys, bags);
  if (!kind) return null;

  switch (kind) {
    case 'verification':
      return buildVerificationReview(bags);
    case 'disbursement':
      return buildDisbursementReview(bags);
    case 'case_action':
      return buildCaseActionReview(actionKeys, bags);
    case 'monitor_proposal':
      return buildMonitorProposalReview(bags);
    default: {
      const unhandled: never = kind;
      void unhandled;
      return null;
    }
  }
}

/** True when a disbursement proposal explicitly lacks valid proof and must stay unapprovable in UI. */
export function isDomainApproveBlocked(review: WorkItemDomainReview | null | undefined): boolean {
  return review?.kind === 'disbursement' && !review.proofValid;
}
