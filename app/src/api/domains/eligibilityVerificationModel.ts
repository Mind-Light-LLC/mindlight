/**
 * Pure Verification room folds and approval guard rules.
 * Keeps eligibilityVerification.ts focused on bounded database reads and writes.
 */
import type { Household, ResidentConsent } from './casesRows';
import { orgLocalDate } from '@lib/orgLocalDate';
import {
  EMERGENCY_EXCEPTION_WINDOW_DAYS,
  EXPIRING_PROOF_WINDOW_DAYS,
  type DocumentRequest,
  type EligibilityPass,
  type EligibilityReceipt,
} from './eligibilityVerificationRows';

const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

export interface VerificationQueueSummary {
  inProgressCount: number;
  readyToApproveCount: number;
  oldestWaitHours: number;
}

export interface AssuranceTierShares {
  verifiedHouseholds: number;
  tier1SourceCount: number;
  tier2DocumentsCount: number;
  tier3SelfAttestedCount: number;
  tier1Source: number;
  tier2Documents: number;
  tier3SelfAttested: number;
}

export interface ExpiringProofsSummary {
  expiringIn14DaysCount: number;
  renewalTextsSentCount: number;
  renewedCount: number;
  receipts: EligibilityReceipt[];
}

export interface EmergencyExceptionItem {
  receiptId: string;
  householdId: string;
  householdName: string | null;
  placedAt: string;
  signingSupervisorId: string | null;
  daysLeft: number;
  overdue: boolean;
}

export interface EmergencyExceptionsSummary {
  openCount: number;
  items: EmergencyExceptionItem[];
}

export interface WalletPassCounts {
  apple: number;
  google: number;
  link: number;
  totalActive: number;
  partnerReusesThisMonth: number;
}

export type WalletPassEligibilityReason =
  | 'confidential_household_forbidden'
  | 'missing_or_unapproved_receipt'
  | 'expired_or_revoked_receipt';

export interface WalletPassEligibility {
  eligible: boolean;
  reason: WalletPassEligibilityReason | null;
}

export type ReceiptApprovalGuardReason =
  | 'named_approver_required'
  | 'receipt_not_pending'
  | 'self_approval_forbidden'
  | 'expires_at_must_be_future';

export interface ReceiptApprovalCheck {
  allowed: boolean;
  reason: ReceiptApprovalGuardReason | null;
  message: string | null;
}

export function isReceiptCurrentlyValid(receipt: EligibilityReceipt, nowMs: number): boolean {
  if (receipt.status !== 'approved' || receipt.revokedAt !== null || !receipt.expiresAt) {
    return false;
  }
  const exp = Date.parse(receipt.expiresAt);
  return Number.isFinite(exp) && exp > nowMs;
}

export function computeVerificationQueueSummary(
  receipts: readonly EligibilityReceipt[],
  documentRequests: readonly DocumentRequest[],
  now: Date = new Date(),
): VerificationQueueSummary {
  const nowMs = now.getTime();
  const pendingReceipts = receipts.filter((r) => r.status === 'pending');
  const inProgressDocs = documentRequests.filter(
    (d) => d.status === 'requested' || d.status === 'received',
  );
  let oldestWaitHours = 0;
  for (const receipt of pendingReceipts) {
    const createdMs = Date.parse(receipt.createdAt);
    if (Number.isFinite(createdMs) && createdMs <= nowMs) {
      const hours = Math.round(((nowMs - createdMs) / HOUR_MS) * 10) / 10;
      if (hours > oldestWaitHours) oldestWaitHours = hours;
    }
  }
  return {
    inProgressCount: inProgressDocs.length,
    readyToApproveCount: pendingReceipts.length,
    oldestWaitHours,
  };
}

const EMPTY_TIER_SHARES: AssuranceTierShares = {
  verifiedHouseholds: 0,
  tier1SourceCount: 0,
  tier2DocumentsCount: 0,
  tier3SelfAttestedCount: 0,
  tier1Source: 0,
  tier2Documents: 0,
  tier3SelfAttested: 0,
};

export function computeAssuranceTierShares(
  receipts: readonly EligibilityReceipt[],
  now: Date = new Date(),
): AssuranceTierShares {
  const nowMs = now.getTime();
  const bestByHousehold = new Map<string, EligibilityReceipt>();
  for (const receipt of receipts) {
    if (!isReceiptCurrentlyValid(receipt, nowMs)) continue;
    const prev = bestByHousehold.get(receipt.householdId);
    if (!prev || Date.parse(receipt.createdAt) >= Date.parse(prev.createdAt)) {
      bestByHousehold.set(receipt.householdId, receipt);
    }
  }
  const total = bestByHousehold.size;
  if (total === 0) return { ...EMPTY_TIER_SHARES };
  let tier1SourceCount = 0;
  let tier2DocumentsCount = 0;
  let tier3SelfAttestedCount = 0;
  for (const receipt of bestByHousehold.values()) {
    if (receipt.source === 'document') tier2DocumentsCount += 1;
    else if (receipt.source === 'self_attestation') tier3SelfAttestedCount += 1;
    else tier1SourceCount += 1;
  }
  const tier1Source = Math.round((tier1SourceCount / total) * 100);
  const tier2Documents = Math.round((tier2DocumentsCount / total) * 100);
  const tier3SelfAttested = Math.max(0, 100 - tier1Source - tier2Documents);
  return {
    verifiedHouseholds: total,
    tier1SourceCount,
    tier2DocumentsCount,
    tier3SelfAttestedCount,
    tier1Source,
    tier2Documents,
    tier3SelfAttested,
  };
}

export function computeExpiringProofs(
  receipts: readonly EligibilityReceipt[],
  documentRequests: readonly DocumentRequest[] = [],
  now: Date = new Date(),
): ExpiringProofsSummary {
  const nowMs = now.getTime();
  const windowEndMs = nowMs + EXPIRING_PROOF_WINDOW_DAYS * DAY_MS;
  const expiring = receipts.filter((r) => {
    if (!isReceiptCurrentlyValid(r, nowMs) || !r.expiresAt) return false;
    return Date.parse(r.expiresAt) <= windowEndMs;
  });
  const expiringHouseholds = new Set(expiring.map((r) => r.householdId));
  const renewalTextsSentCount = documentRequests.filter(
    (d) => d.householdId !== null && expiringHouseholds.has(d.householdId) && d.linkTokenSha256,
  ).length;
  const supersededHouseholds = new Set(
    receipts.filter((r) => r.status === 'superseded').map((r) => r.householdId),
  );
  let renewedCount = 0;
  for (const hhId of supersededHouseholds) {
    const hasFresh = receipts.some(
      (r) =>
        r.householdId === hhId &&
        isReceiptCurrentlyValid(r, nowMs) &&
        r.expiresAt !== null &&
        Date.parse(r.expiresAt) > windowEndMs,
    );
    if (hasFresh) renewedCount += 1;
  }
  return {
    expiringIn14DaysCount: expiring.length,
    renewalTextsSentCount,
    renewedCount,
    receipts: expiring,
  };
}

export function computeEmergencyExceptions(
  receipts: readonly EligibilityReceipt[],
  households: readonly Household[] = [],
  now: Date = new Date(),
): EmergencyExceptionsSummary {
  const nowMs = now.getTime();
  const hhNames = new Map(households.map((h) => [h.id, h.displayName]));
  const verifiedSourceOrDoc = new Set<string>();
  for (const r of receipts) {
    if (isReceiptCurrentlyValid(r, nowMs) && r.source !== 'self_attestation') {
      verifiedSourceOrDoc.add(r.householdId);
    }
  }
  const items: EmergencyExceptionItem[] = [];
  for (const r of receipts) {
    if (r.source !== 'self_attestation') continue;
    if (r.status !== 'pending' && r.status !== 'approved') continue;
    if (verifiedSourceOrDoc.has(r.householdId)) continue;
    const placedAt = r.approvedAt ?? r.createdAt;
    const placedMs = Date.parse(placedAt);
    if (!Number.isFinite(placedMs)) continue;
    const dueMs = placedMs + EMERGENCY_EXCEPTION_WINDOW_DAYS * DAY_MS;
    items.push({
      receiptId: r.id,
      householdId: r.householdId,
      householdName: r.householdName ?? hhNames.get(r.householdId) ?? null,
      placedAt,
      signingSupervisorId: r.approvedBy,
      daysLeft: Math.max(0, Math.ceil((dueMs - nowMs) / DAY_MS)),
      overdue: dueMs < nowMs,
    });
  }
  return { openCount: items.length, items };
}

export function canIssueWalletPass(
  household: Pick<Household, 'restricted'> | null,
  receipt: EligibilityReceipt | null,
  now: Date = new Date(),
): WalletPassEligibility {
  if (!household || household.restricted || receipt?.householdRestricted) {
    return { eligible: false, reason: 'confidential_household_forbidden' };
  }
  if (!receipt || receipt.status !== 'approved') {
    return { eligible: false, reason: 'missing_or_unapproved_receipt' };
  }
  if (!isReceiptCurrentlyValid(receipt, now.getTime())) {
    return { eligible: false, reason: 'expired_or_revoked_receipt' };
  }
  return { eligible: true, reason: null };
}

export function computeWalletPassCounts(
  passes: readonly EligibilityPass[],
  households: readonly Household[] = [],
  consents: readonly ResidentConsent[] = [],
  now: Date = new Date(),
): WalletPassCounts {
  const todayIso = orgLocalDate(now);
  const restrictedIds = new Set(households.filter((h) => h.restricted).map((h) => h.id));
  let apple = 0;
  let google = 0;
  let link = 0;
  for (const pass of passes) {
    if (pass.householdRestricted || restrictedIds.has(pass.householdId)) continue;
    if (pass.status !== 'issued' || pass.revokedAt !== null || pass.goodThrough < todayIso)
      continue;
    if (pass.platform === 'apple') apple += 1;
    else if (pass.platform === 'google') google += 1;
    else link += 1;
  }
  const monthPrefix = todayIso.slice(0, 7);
  const partnerReusesThisMonth = consents.filter(
    (c) =>
      c.kind === 'wallet_pass' && c.revokedAt === null && c.grantedAt.slice(0, 7) === monthPrefix,
  ).length;
  return { apple, google, link, totalActive: apple + google + link, partnerReusesThisMonth };
}

function denyApproval(reason: ReceiptApprovalGuardReason, message: string): ReceiptApprovalCheck {
  return { allowed: false, reason, message };
}

export function checkReceiptApprovalEligibility(params: {
  receipt: Pick<EligibilityReceipt, 'status' | 'createdBy'>;
  approverUserId: string | null;
  expiresAt: string;
  now?: Date;
}): ReceiptApprovalCheck {
  const approver = params.approverUserId?.trim() ?? '';
  if (!approver) {
    return denyApproval(
      'named_approver_required',
      'A named approver must be signed in before approving an eligibility receipt.',
    );
  }
  if (params.receipt.status !== 'pending') {
    return denyApproval(
      'receipt_not_pending',
      'Only a pending eligibility receipt can be approved.',
    );
  }
  if (params.receipt.createdBy && params.receipt.createdBy === approver) {
    return denyApproval(
      'self_approval_forbidden',
      'A second named approver must approve an eligibility receipt you submitted.',
    );
  }
  const expMs = Date.parse(params.expiresAt);
  if (!Number.isFinite(expMs) || expMs <= (params.now ?? new Date()).getTime()) {
    return denyApproval(
      'expires_at_must_be_future',
      'Approval needs an expiration date in the future.',
    );
  }
  return { allowed: true, reason: null, message: null };
}
