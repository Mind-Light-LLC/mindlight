/**
 * First-class per-card clearance and confidential-case RBAC policy (`CardAccessPolicy`)
 * enforced uniformly before rendering a card face, opening `CardPopup`, or composing a
 * custom view (`customViewCompose.ts`).
 *
 * Fails closed whenever a viewer seat is missing/unrecognized, lacks required role tier,
 * is outside `allowedRoles`, lacks `requiresCapability`, or lacks `requiresAssignedCaseAccess`.
 */
import { CARD_ROLE_TIER, CASE_DENIED_ROLES, type CardViewer } from './cardVisibility.ts';

export interface CardAccessPolicy {
  /** Highest numeric tier permitted (0 = leadership .. 6 = intern). Higher numbers fail closed. */
  readonly minRoleTier?: number;
  /** Explicit allowlist of workspace/operator roles permitted to view or open the card. */
  readonly allowedRoles?: readonly string[];
  /** Capability (or capabilities) required on `viewer.capabilities`. */
  readonly requiresCapability?: string | readonly string[];
  /** Requires confidential case clearance AND explicit household/case assignment. */
  readonly requiresAssignedCaseAccess?: boolean;
  /** Forces read-only mode for auditor seats (`role === 'auditor'` or `viewer.isAuditor`). */
  readonly auditorReadOnly?: boolean | string;
}

export type CardAccessDenialReason =
  | 'invalid_viewer'
  | 'case_access_denied'
  | 'assigned_case_required'
  | 'role_tier_insufficient'
  | 'role_not_allowed'
  | 'missing_capability'
  | 'auditor_read_only';

export interface CardAccessDecision {
  readonly allowed: boolean;
  readonly reason: CardAccessDenialReason | null;
  readonly readOnly: boolean;
  readonly readOnlyActor: string | null;
  readonly message: string | null;
}

const isCaseDeniedRole = (role: string): boolean =>
  (CASE_DENIED_ROLES as readonly string[]).includes(role);

/** Caseworker-only confidential household card policy. */
export const CASEWORKER_HOUSEHOLD_CARD_POLICY: CardAccessPolicy = {
  minRoleTier: 4,
  allowedRoles: [
    'founder',
    'owner',
    'executive_director',
    'admin',
    'program_director',
    'case_manager',
  ],
  requiresAssignedCaseAccess: true,
};

/** Dual-approver proof-locked disbursement card policy. */
export const DUAL_APPROVER_DISBURSEMENT_CARD_POLICY: CardAccessPolicy = {
  minRoleTier: 2,
  allowedRoles: ['founder', 'owner', 'executive_director', 'admin', 'finance', 'auditor'],
  requiresCapability: 'disbursement.dual_approve',
  auditorReadOnly: 'Finance Approvers',
};

/** Income-verification evidence card policy. */
export const INCOME_VERIFICATION_EVIDENCE_CARD_POLICY: CardAccessPolicy = {
  minRoleTier: 4,
  allowedRoles: [
    'founder',
    'owner',
    'executive_director',
    'admin',
    'finance',
    'program_director',
    'case_manager',
    'auditor',
  ],
  requiresCapability: 'verification.read_evidence',
  auditorReadOnly: 'Verification Officers',
};

/** Auditor and compliance leadership read-only receipt card policy. */
export const AUDITOR_READ_ONLY_CARD_POLICY: CardAccessPolicy = {
  minRoleTier: 2,
  allowedRoles: [
    'founder',
    'owner',
    'executive_director',
    'board_chair',
    'admin',
    'board_member',
    'finance',
    'director',
    'auditor',
  ],
  auditorReadOnly: 'Compliance Leadership',
};

function normalizedRole(viewer: CardViewer): string {
  return (viewer.role ?? '').trim().toLowerCase();
}

function validTierOf(viewer: CardViewer): number {
  if (!Number.isInteger(viewer.tier) || viewer.tier < 0 || viewer.tier > 6) return 99;
  if (viewer.role !== undefined) {
    const role = normalizedRole(viewer);
    if (!role || !(role in CARD_ROLE_TIER)) return 99;
  }
  return viewer.tier;
}

/** True when `viewer` operates in an auditor compliance review seat. */
export function isAuditorViewer(viewer: CardViewer): boolean {
  return viewer.isAuditor === true || normalizedRole(viewer) === 'auditor';
}

/** True when `viewer` holds explicit assigned household/case access. */
export function hasAssignedCaseAccess(viewer: CardViewer): boolean {
  if (viewer.assignedCaseAccess === true) return true;
  if (!Array.isArray(viewer.assignedCaseIds)) return false;
  return viewer.assignedCaseIds.some((id) => typeof id === 'string' && id.trim().length > 0);
}

function requiredCapabilities(spec: string | readonly string[] | undefined): string[] {
  if (spec === undefined) return [];
  const list = typeof spec === 'string' ? [spec] : spec;
  return list.map((item) => item.trim()).filter(Boolean);
}

function deny(reason: CardAccessDenialReason, message: string): CardAccessDecision {
  return { allowed: false, reason, readOnly: false, readOnlyActor: null, message };
}

/** Evaluates `CardAccessPolicy` against `viewer`, failing closed on any unmet requirement. */
export function evaluateCardAccessPolicy(
  policy: CardAccessPolicy | undefined,
  viewer: CardViewer,
): CardAccessDecision {
  const tier = validTierOf(viewer);
  if (tier > 6) {
    return deny('invalid_viewer', 'Sign in with an active workspace role to view this card.');
  }
  if (!policy) {
    return { allowed: true, reason: null, readOnly: false, readOnlyActor: null, message: null };
  }

  const role = normalizedRole(viewer);

  if (policy.requiresAssignedCaseAccess) {
    if (!role || isCaseDeniedRole(role) || isAuditorViewer(viewer)) {
      return deny(
        'case_access_denied',
        "Can't access card: confidential household records are restricted from this role.",
      );
    }
    if (!hasAssignedCaseAccess(viewer)) {
      return deny(
        'assigned_case_required',
        "Can't access card: assigned caseworker household clearance is required.",
      );
    }
  }

  if (policy.minRoleTier !== undefined) {
    if (
      !Number.isInteger(policy.minRoleTier) ||
      policy.minRoleTier < 0 ||
      policy.minRoleTier > 6 ||
      tier > policy.minRoleTier
    ) {
      return deny(
        'role_tier_insufficient',
        "Can't access card: your role tier does not have clearance for this card.",
      );
    }
  }

  if (policy.allowedRoles !== undefined) {
    const allowedSet = new Set(
      policy.allowedRoles.map((entry) => entry.trim().toLowerCase()).filter(Boolean),
    );
    if (!role || allowedSet.size === 0 || !allowedSet.has(role)) {
      return deny(
        'role_not_allowed',
        "Can't access card: this card is restricted to authorized operator roles.",
      );
    }
  }

  const neededCaps = requiredCapabilities(policy.requiresCapability);
  if (neededCaps.length > 0) {
    const held = new Set((viewer.capabilities ?? []).map((cap) => cap.trim()).filter(Boolean));
    if (neededCaps.some((cap) => !held.has(cap))) {
      return deny(
        'missing_capability',
        `Can't access card: missing required capability (${neededCaps.join(', ')}).`,
      );
    }
  }

  const readOnly = Boolean(policy.auditorReadOnly) && isAuditorViewer(viewer);
  const readOnlyActor = readOnly
    ? typeof policy.auditorReadOnly === 'string' && policy.auditorReadOnly.trim()
      ? policy.auditorReadOnly.trim()
      : 'Authorized operators'
    : null;

  return { allowed: true, reason: null, readOnly, readOnlyActor, message: null };
}

/** Returns the actor string for `CardFrame`'s `viewOnly` notice when auditor read-only applies. */
export function cardAccessViewOnly(
  card: { readonly accessPolicy?: CardAccessPolicy },
  viewer: CardViewer,
): string | null {
  const decision = evaluateCardAccessPolicy(card.accessPolicy, viewer);
  return decision.allowed && decision.readOnly ? decision.readOnlyActor : null;
}

const ASSIGNED_HOUSEHOLD_PROMPT_RE =
  /\b(assigned\s+(?:cases?|households?)|caseworker[- ]only|household\s+(?:confidential|case\s+notes?|intake\s+files?))\b/i;
const DUAL_APPROVER_PROMPT_RE =
  /\b(dual[- ]approv\w*\s+disbursements?|disbursement\s+release|release\s+disbursements?)\b/i;
const EVIDENCE_PROMPT_RE =
  /\b(income[- ]verification\s+evidence|verification\s+evidence|paystubs?|tax\s+returns?|bank\s+statements?)\b/i;

const MUTATING_TASK_PROMPT_RE =
  /\b(buttons?|tasks?|workflows?|automations?|automate|assign|release|disburse|send)\b/i;

/** Infers a `CardAccessPolicy` for safety-net custom view composition when no explicit policy is passed. */
export function inferPromptCardAccessPolicy(
  prompt: string,
  dataset?: string,
): CardAccessPolicy | undefined {
  if (ASSIGNED_HOUSEHOLD_PROMPT_RE.test(prompt)) return CASEWORKER_HOUSEHOLD_CARD_POLICY;
  if (DUAL_APPROVER_PROMPT_RE.test(prompt)) return DUAL_APPROVER_DISBURSEMENT_CARD_POLICY;
  if (EVIDENCE_PROMPT_RE.test(prompt)) return INCOME_VERIFICATION_EVIDENCE_CARD_POLICY;
  if (dataset === 'audit_trail_receipts') return AUDITOR_READ_ONLY_CARD_POLICY;
  if (dataset === 'proof_locked_disbursements') {
    return { minRoleTier: 2, auditorReadOnly: 'Finance Approvers' };
  }
  return undefined;
}

/** Returns an error string when `viewer` fails per-card or auditor read-only compose gating, or `null` when allowed. */
export function checkComposePolicyError(args: {
  readonly prompt: string;
  readonly viewer: CardViewer;
  readonly dataset?: string;
  readonly accessPolicy?: CardAccessPolicy;
  readonly isTask?: boolean;
}): string | null {
  if (
    isAuditorViewer(args.viewer) &&
    (args.isTask === true || MUTATING_TASK_PROMPT_RE.test(args.prompt))
  ) {
    return "Can't create workflow: auditor seats have read-only access and cannot create workspace automations.";
  }
  const policy = args.accessPolicy ?? inferPromptCardAccessPolicy(args.prompt, args.dataset);
  if (!policy) return null;
  const check = evaluateCardAccessPolicy(policy, args.viewer);
  return check.allowed ? null : (check.message ?? 'Action is not permitted for your role.');
}
