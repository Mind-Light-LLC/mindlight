/**
 * Assistance request row parser and deterministic Proof-Lock Evaluator.
 * Serves planned_surfaces.financials_disbursements in config/product-contract.yaml.
 */
import type { ChecklistItem } from './casesRows';
import type { EligibilityReceipt } from './eligibilityVerificationRows';
import { oneOf, optEmbed, optNum, optStr, reqBool, reqNum, reqStr, type Row } from './roomRead';

export const PAYEE_KINDS = ['landlord', 'utility', 'vendor', 'resident', 'other'] as const;
export type PayeeKind = (typeof PAYEE_KINDS)[number];

export const ASSISTANCE_REQUEST_STATUSES = [
  'draft',
  'submitted',
  'approved',
  'rejected',
  'paid',
  'cancelled',
] as const;
export type AssistanceRequestStatus = (typeof ASSISTANCE_REQUEST_STATUSES)[number];

export const PROOF_LOCK_BLOCKING_REASONS = [
  'expired_or_missing_proof',
  'incomplete_case_checklist',
  'missing_payee_w9',
  'same_person_approver_blocked',
] as const;
export type ProofLockBlockingReason = (typeof PROOF_LOCK_BLOCKING_REASONS)[number];

export const W9_READY_STATUSES = new Set([
  'verified',
  'on_file',
  'received',
  'complete',
  'completed',
  'approved',
  'exempt',
]);
const W9_ITEM_KEY = /(?:^|_)(?:w9|w_9)(?:$|_)/i;
const EXTERNAL_W9_PAYEE_KINDS = new Set<PayeeKind>(['landlord', 'utility', 'vendor']);

export interface AssistanceRequest {
  id: string;
  nonprofitId: string;
  householdId: string;
  householdName: string | null;
  householdRestricted: boolean;
  enrollmentId: string | null;
  programId: string | null;
  receiptId: string | null;
  fundId: string | null;
  fundName: string | null;
  fundExpiresAt: string | null;
  fundRestrictionType: string | null;
  fundBalanceDollars: number | null;
  payeeKind: PayeeKind;
  payeeName: string;
  payeeVendorId: string | null;
  payeeVendorW9Status: string | null;
  amountCents: number;
  currency: 'USD';
  purpose: string;
  status: AssistanceRequestStatus;
  requestedBy: string | null;
  approvedBy: string | null;
  approvedAt: string | null;
  paidAt: string | null;
  decisionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ProofLockEvaluation {
  requestId: string;
  state: 'ready' | 'blocked';
  blockingReasons: ProofLockBlockingReason[];
  proofValidThrough: string | null;
}

export function toAssistanceRequest(row: Row): AssistanceRequest {
  const household = optEmbed(row, 'households');
  const vendor = optEmbed(row, 'vendors');
  const fund = optEmbed(row, 'nonprofit_funds');
  return {
    id: reqStr(row, 'id'),
    nonprofitId: reqStr(row, 'nonprofit_id'),
    householdId: reqStr(row, 'household_id'),
    householdName: household ? optStr(household, 'display_name') : null,
    householdRestricted: household ? reqBool(household, 'restricted') : false,
    enrollmentId: optStr(row, 'enrollment_id'),
    programId: optStr(row, 'program_id'),
    receiptId: optStr(row, 'receipt_id'),
    fundId: optStr(row, 'fund_id'),
    fundName: fund ? optStr(fund, 'name') : null,
    fundExpiresAt: fund ? optStr(fund, 'expires_at') : null,
    fundRestrictionType: fund ? optStr(fund, 'restriction_type') : null,
    fundBalanceDollars: fund ? optNum(fund, 'balance') : null,
    payeeKind: oneOf(row, 'payee_kind', PAYEE_KINDS),
    payeeName: reqStr(row, 'payee_name'),
    payeeVendorId: optStr(row, 'payee_vendor_id'),
    payeeVendorW9Status: vendor ? optStr(vendor, 'w9_status') : null,
    amountCents: reqNum(row, 'amount_cents'),
    currency: oneOf(row, 'currency', ['USD'] as const),
    purpose: reqStr(row, 'purpose'),
    status: oneOf(row, 'status', ASSISTANCE_REQUEST_STATUSES),
    requestedBy: optStr(row, 'requested_by'),
    approvedBy: optStr(row, 'approved_by'),
    approvedAt: optStr(row, 'approved_at'),
    paidAt: optStr(row, 'paid_at'),
    decisionReason: optStr(row, 'decision_reason'),
    createdAt: reqStr(row, 'created_at'),
    updatedAt: reqStr(row, 'updated_at'),
  };
}

function relevantChecklistItems(
  request: AssistanceRequest,
  checklistItems: readonly ChecklistItem[],
): ChecklistItem[] {
  if (request.enrollmentId) {
    return checklistItems.filter((item) => item.enrollmentId === request.enrollmentId);
  }
  if (request.programId) {
    return checklistItems.filter((item) => item.programId === request.programId);
  }
  return [...checklistItems];
}

function hasSatisfiedW9(
  request: AssistanceRequest,
  scopedChecklist: readonly ChecklistItem[],
): boolean {
  const openW9Item = scopedChecklist.some(
    (item) => W9_ITEM_KEY.test(item.itemKey) && item.status === 'open',
  );
  if (openW9Item) return false;
  if (!EXTERNAL_W9_PAYEE_KINDS.has(request.payeeKind)) return true;
  const vendorStatus = request.payeeVendorW9Status?.trim().toLowerCase() ?? '';
  if (W9_READY_STATUSES.has(vendorStatus)) return true;
  return scopedChecklist.some(
    (item) =>
      W9_ITEM_KEY.test(item.itemKey) &&
      (item.status === 'done' || item.status === 'waived' || item.status === 'not_applicable'),
  );
}

/** Deterministic Proof-Lock Evaluator for a single assistance request. */
export function evaluateProofLock(params: {
  request: AssistanceRequest;
  receipt: EligibilityReceipt | null;
  checklistItems?: readonly ChecklistItem[];
  actorUserId?: string | null;
  now?: Date;
}): ProofLockEvaluation {
  const { request, receipt } = params;
  const nowMs = (params.now ?? new Date()).getTime();
  const reasons: ProofLockBlockingReason[] = [];

  const expMs = receipt?.expiresAt ? Date.parse(receipt.expiresAt) : Number.NaN;
  const validProof =
    request.receiptId !== null &&
    receipt !== null &&
    receipt.id === request.receiptId &&
    receipt.nonprofitId === request.nonprofitId &&
    receipt.householdId === request.householdId &&
    receipt.status === 'approved' &&
    receipt.revokedAt === null &&
    Number.isFinite(expMs) &&
    expMs > nowMs;

  if (!validProof) reasons.push('expired_or_missing_proof');

  const scoped = relevantChecklistItems(request, params.checklistItems ?? []);
  if (scoped.some((item) => item.required && item.status === 'open')) {
    reasons.push('incomplete_case_checklist');
  }

  if (!hasSatisfiedW9(request, scoped)) {
    reasons.push('missing_payee_w9');
  }

  const actor = params.actorUserId?.trim() || null;
  const selfActor = actor !== null && request.requestedBy !== null && request.requestedBy === actor;
  const selfApproved =
    request.requestedBy !== null &&
    request.approvedBy !== null &&
    request.requestedBy === request.approvedBy;
  if (selfActor || selfApproved) {
    reasons.push('same_person_approver_blocked');
  }

  return {
    requestId: request.id,
    state: reasons.length === 0 ? 'ready' : 'blocked',
    blockingReasons: reasons,
    proofValidThrough: validProof && receipt ? receipt.expiresAt : null,
  };
}
