/**
 * Pure Audit Readiness chain-link evaluator and clearing-room exception grouper.
 * Serves planned_surfaces.auditing in config/product-contract.yaml.
 */
import type { InspectorBundleRowInput } from './auditingRoomCsv';
import type { ChecklistItem, Household, ResidentConsent } from './casesRows';
import type { AssistanceRequest } from './disbursementsRows';
import { EXPIRING_PROOF_WINDOW_DAYS, type EligibilityReceipt } from './eligibilityVerificationRows';

const DAY_MS = 24 * 60 * 60 * 1000;

export const CLEARING_ROOMS = ['Cases', 'Verification', 'Financials'] as const;
export type ClearingRoom = (typeof CLEARING_ROOMS)[number];

export type AuditExceptionKind =
  | 'missing_or_revoked_consent'
  | 'missing_or_expired_proof'
  | 'incomplete_case_checklist'
  | 'missing_named_approval'
  | 'unmatched_drawdown_fund';

export interface ChainLinkCount {
  passed: number;
  total: number;
}

export interface AuditChainLinks {
  consent: ChainLinkCount;
  validProof: ChainLinkCount;
  checklistComplete: ChainLinkCount;
  namedApproval: ChainLinkCount;
  drawdownMatched: ChainLinkCount;
}

export interface AuditExceptionGroup {
  kind: AuditExceptionKind;
  label: string;
  clearingRoom: ClearingRoom;
  count: number;
  amountCents: number;
  requestIds: string[];
}

export interface AuditReadinessSummary {
  totalPaidCents: number;
  backedPaidCents: number;
  backedDollarsPercent: number;
  exceptionCount: number;
  chainLinks: AuditChainLinks;
  exceptions: AuditExceptionGroup[];
  inspectorRows: InspectorBundleRowInput[];
}

const EXCEPTION_METADATA: Readonly<
  Record<AuditExceptionKind, { label: string; clearingRoom: ClearingRoom }>
> = {
  missing_or_revoked_consent: {
    label: 'Missing or revoked resident consent',
    clearingRoom: 'Cases',
  },
  incomplete_case_checklist: {
    label: 'Incomplete required case checklist',
    clearingRoom: 'Cases',
  },
  missing_or_expired_proof: {
    label: 'Missing, unapproved, or expired eligibility proof',
    clearingRoom: 'Verification',
  },
  missing_named_approval: {
    label: 'Missing named second approver',
    clearingRoom: 'Financials',
  },
  unmatched_drawdown_fund: {
    label: 'Paid request not matched to a drawdown fund',
    clearingRoom: 'Financials',
  },
};

function hasValidConsentAt(
  request: AssistanceRequest,
  receipt: EligibilityReceipt | null,
  consents: readonly ResidentConsent[],
  atMs: number,
): boolean {
  return consents.some((c) => {
    const matchesTarget =
      (receipt?.consentId !== null && receipt?.consentId === c.id) ||
      c.householdId === request.householdId ||
      (receipt?.applicantPersonId !== null && c.personId === receipt?.applicantPersonId);
    if (!matchesTarget) return false;
    if (c.revokedAt !== null && Date.parse(c.revokedAt) <= atMs) return false;
    if (c.expiresAt !== null && Date.parse(c.expiresAt) <= atMs) return false;
    return Date.parse(c.grantedAt) <= atMs;
  });
}

function isChecklistCompleteFor(
  request: AssistanceRequest,
  checklistItems: readonly ChecklistItem[],
): boolean {
  const scoped = request.enrollmentId
    ? checklistItems.filter((i) => i.enrollmentId === request.enrollmentId)
    : request.programId
      ? checklistItems.filter((i) => i.programId === request.programId)
      : [];
  return !scoped.some((i) => i.required && i.status === 'open');
}

function inPeriod(isoDate: string | null, periodStart?: string, periodEnd?: string): boolean {
  if (!periodStart && !periodEnd) return true;
  if (!isoDate) return false;
  const ts = Date.parse(isoDate);
  if (!Number.isFinite(ts)) return false;
  if (periodStart && ts < Date.parse(periodStart)) return false;
  if (periodEnd && ts > Date.parse(periodEnd)) return false;
  return true;
}

export function countExpiringProofsIn14Days(
  receipts: readonly EligibilityReceipt[],
  now: Date = new Date(),
): number {
  const nowMs = now.getTime();
  const cutoffMs = nowMs + EXPIRING_PROOF_WINDOW_DAYS * DAY_MS;
  return receipts.filter((r) => {
    if (r.status !== 'approved' || r.revokedAt !== null || !r.expiresAt) return false;
    const exp = Date.parse(r.expiresAt);
    return Number.isFinite(exp) && exp > nowMs && exp <= cutoffMs;
  }).length;
}

export function computeAuditReadiness(params: {
  requests: readonly AssistanceRequest[];
  receipts: readonly EligibilityReceipt[];
  consents: readonly ResidentConsent[];
  checklistItems: readonly ChecklistItem[];
  households: readonly Household[];
  periodStart?: string;
  periodEnd?: string;
  now?: Date;
}): AuditReadinessSummary {
  const nowMs = (params.now ?? new Date()).getTime();
  const receiptsById = new Map(params.receipts.map((r) => [r.id, r]));
  const householdsById = new Map(params.households.map((h) => [h.id, h]));
  const paidRequests = params.requests.filter(
    (r) =>
      r.status === 'paid' &&
      inPeriod(r.paidAt ?? r.updatedAt, params.periodStart, params.periodEnd),
  );

  const total = paidRequests.length;
  let consentPassed = 0;
  let validProofPassed = 0;
  let checklistPassed = 0;
  let namedApprovalPassed = 0;
  let drawdownPassed = 0;
  let totalPaidCents = 0;
  let backedPaidCents = 0;

  const buckets = new Map<AuditExceptionKind, { amountCents: number; requestIds: string[] }>();
  const recordException = (kind: AuditExceptionKind, req: AssistanceRequest) => {
    const cur = buckets.get(kind) ?? { amountCents: 0, requestIds: [] };
    cur.amountCents += req.amountCents;
    cur.requestIds.push(req.id);
    buckets.set(kind, cur);
  };

  const inspectorRows: InspectorBundleRowInput[] = [];

  for (const req of paidRequests) {
    totalPaidCents += req.amountCents;
    const refMs = req.paidAt ? Date.parse(req.paidAt) : nowMs;
    const checkMs = Number.isFinite(refMs) ? refMs : nowMs;
    const receipt = req.receiptId ? (receiptsById.get(req.receiptId) ?? null) : null;
    const hh = householdsById.get(req.householdId);

    const consentOk = hasValidConsentAt(req, receipt, params.consents, checkMs);
    if (consentOk) consentPassed += 1;
    else recordException('missing_or_revoked_consent', req);

    const expMs = receipt?.expiresAt ? Date.parse(receipt.expiresAt) : Number.NaN;
    const proofOk =
      receipt !== null &&
      receipt.householdId === req.householdId &&
      receipt.status === 'approved' &&
      receipt.revokedAt === null &&
      Number.isFinite(expMs) &&
      expMs > checkMs;
    if (proofOk) validProofPassed += 1;
    else recordException('missing_or_expired_proof', req);

    const checklistOk = isChecklistCompleteFor(req, params.checklistItems);
    if (checklistOk) checklistPassed += 1;
    else recordException('incomplete_case_checklist', req);

    const approvalOk =
      req.approvedBy !== null &&
      req.approvedAt !== null &&
      req.approvedBy !== req.requestedBy &&
      receipt?.approvedBy !== null;
    if (approvalOk) namedApprovalPassed += 1;
    else recordException('missing_named_approval', req);

    const drawdownOk = req.fundId !== null && req.paidAt !== null && proofOk;
    if (drawdownOk) drawdownPassed += 1;
    else recordException('unmatched_drawdown_fund', req);

    if (proofOk && checklistOk) {
      backedPaidCents += req.amountCents;
    }

    inspectorRows.push({
      request: req,
      receipt,
      householdDisplayName: req.householdName ?? hh?.displayName ?? null,
      householdRestricted: req.householdRestricted || Boolean(hh?.restricted),
      consentValid: consentOk,
      checklistComplete: checklistOk,
    });
  }

  const exceptions: AuditExceptionGroup[] = [...buckets.entries()]
    .map(([kind, info]) => ({
      kind,
      label: EXCEPTION_METADATA[kind].label,
      clearingRoom: EXCEPTION_METADATA[kind].clearingRoom,
      count: info.requestIds.length,
      amountCents: info.amountCents,
      requestIds: info.requestIds,
    }))
    .sort((a, b) => b.count - a.count);

  const exceptionCount = exceptions.reduce((sum, group) => sum + group.count, 0);
  const backedDollarsPercent =
    totalPaidCents > 0 ? Math.round((backedPaidCents / totalPaidCents) * 100) : 100;

  return {
    totalPaidCents,
    backedPaidCents,
    backedDollarsPercent,
    exceptionCount,
    chainLinks: {
      consent: { passed: consentPassed, total },
      validProof: { passed: validProofPassed, total },
      checklistComplete: { passed: checklistPassed, total },
      namedApproval: { passed: namedApprovalPassed, total },
      drawdownMatched: { passed: drawdownPassed, total },
    },
    exceptions,
    inspectorRows,
  };
}
