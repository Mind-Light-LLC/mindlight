/**
 * Privacy, confidentiality, formatting, and Proof-Lock + second-approver guards
 * for planned_surfaces.financials_disbursements.
 */
import type {
  EvaluatedAssistanceRequest,
  ProofLockBlockingReason,
} from '@api/domains/disbursements';
import { v8Initials } from '@features/widgets';

export const MAX_REQUEST_ROWS = 4;
export const MAX_PROOF_BACKED_FUND_ROWS = 2;
export const MAX_BANK_AND_BOOKS_ROWS = 2;
export const MAX_APPROVAL_TRAIL_ROWS = 3;

export const CONFIDENTIAL_HOUSEHOLD_LABEL = 'Confidential household';
export const UNRESTRICTED_RUNWAY_NOTE = 'Restricted funds not counted';
export const MISSING_W9_BLOCKED_NOTE = 'Payments to payees missing a W-9 stay blocked.';

const SENSITIVE_RESIDENT_DETAIL_RE =
  /\b(?:ssn|social\s*security|routing\s*(?:number|no|#)?|account\s*(?:number|no|#)|bank\s*login|plaid\s*token|password|annual\s*income|monthly\s*income|gross\s*income|net\s*income|paystub)\b[:\s]*[^\s,.;]*/gi;
const RAW_ACCOUNT_DIGITS_RE = /\b\d{3}-\d{2}-\d{4}\b|\b\d{8,17}\b/g;

export interface OrgFundLedgerEntry {
  id: string;
  name: string;
  type: string;
  balanceDollars: number;
  createdAt?: string | null;
  expiresAt?: string | null;
}

export interface DisbursementRequestRowView {
  id: string;
  payeeName: string;
  residentLabel: string;
  payeeForResident: string;
  amountCents: number;
  amountFormatted: string;
  fundName: string;
  status: EvaluatedAssistanceRequest['request']['status'];
  lockState: 'ready' | 'blocked';
  lockChipLabel: 'Ready' | 'Blocked';
  proofOrBlockText: string;
  blockingReasons: readonly ProofLockBlockingReason[];
  requestedBy: string | null;
  requesterName?: string;
  requesterInitials: string;
  selfApprovalBlocked: boolean;
  canRelease: boolean;
  releaseBlockedReason: string | null;
}

export interface ProofBackedFundRowView {
  fundId: string;
  fundName: string;
  spentDollars: number;
  awardDollars: number;
  spentPercent: number;
  proofBackedPercent: number;
}

export interface BankAndBooksRowView {
  key: 'bank' | 'books';
  label: string;
  connected: boolean;
  syncLabel: string;
}

export interface ApprovalTrailRowView {
  id: string;
  amountFormatted: string;
  payeeName: string;
  residentLabel: string;
  requesterName?: string;
  approverName?: string;
  initialsChain: string;
  dateLabel: string;
  approvedAtIso?: string;
}

export function sanitizeResidentSafeText(raw: string | null | undefined, fallback: string): string {
  if (!raw) return fallback;
  const cleaned = raw
    .replace(SENSITIVE_RESIDENT_DETAIL_RE, '')
    .replace(RAW_ACCOUNT_DIGITS_RE, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > 0 ? cleaned : fallback;
}

function toAssignedSet(ids?: ReadonlySet<string> | readonly string[]): ReadonlySet<string> {
  if (!ids) return new Set<string>();
  return ids instanceof Set ? ids : new Set(ids);
}

export function formatResidentHouseholdLabel(
  item: Pick<
    EvaluatedAssistanceRequest['request'],
    'householdId' | 'householdName' | 'householdRestricted'
  >,
  assignedHouseholdIds?: ReadonlySet<string> | readonly string[],
  restrictedHouseholdsById?: ReadonlySet<string>,
): string {
  const isRestricted =
    item.householdRestricted || (restrictedHouseholdsById?.has(item.householdId) ?? false);
  const assigned = toAssignedSet(assignedHouseholdIds);
  if (isRestricted && !assigned.has(item.householdId)) {
    return CONFIDENTIAL_HOUSEHOLD_LABEL;
  }
  return sanitizeResidentSafeText(item.householdName, 'Resident household');
}

export function formatBlockingReason(reason: ProofLockBlockingReason): string {
  switch (reason) {
    case 'incomplete_case_checklist':
      return 'Incomplete case checklist';
    case 'missing_payee_w9':
      return 'Missing payee W-9';
    case 'same_person_approver_blocked':
      return 'Requester cannot approve';
    case 'expired_or_missing_proof':
    default:
      return 'Expired or missing proof';
  }
}

export function formatShortUtcDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function resolveActorInitials(
  userId: string | null,
  namesById: Readonly<Record<string, string>>,
): string {
  if (!userId) return 'NA';
  const named = namesById[userId]?.trim();
  if (named) return v8Initials(named) || 'ST';
  return 'ST';
}

export function resolveActorName(
  userId: string | null,
  namesById: Readonly<Record<string, string>>,
  fallback = 'Finance staff',
): string {
  if (!userId) return fallback;
  return namesById[userId]?.trim() || fallback;
}

export function canReleaseDisbursement(params: {
  evaluated: EvaluatedAssistanceRequest;
  actorUserId?: string | null;
  canApproveFinance?: boolean;
}): { allowed: boolean; reason: string | null } {
  const { evaluated, actorUserId, canApproveFinance = false } = params;
  const actor = actorUserId?.trim() || null;
  if (!canApproveFinance || !actor) {
    return { allowed: false, reason: 'Finance approver authority required' };
  }
  if (evaluated.request.status !== 'submitted' && evaluated.request.status !== 'draft') {
    return { allowed: false, reason: 'Payment is not awaiting release' };
  }
  if (evaluated.request.requestedBy && evaluated.request.requestedBy === actor) {
    return { allowed: false, reason: 'Second approver required: requester cannot approve' };
  }
  if (evaluated.proofLock.state !== 'ready' || evaluated.proofLock.blockingReasons.length > 0) {
    const primary = evaluated.proofLock.blockingReasons[0] ?? 'expired_or_missing_proof';
    return { allowed: false, reason: `Blocked: ${formatBlockingReason(primary)}` };
  }
  return { allowed: true, reason: null };
}
