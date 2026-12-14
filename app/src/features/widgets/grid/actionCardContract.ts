/**
 * Unified Action Card Contract (Phase 2).
 *
 * Collapses Nonprofit card modules (`CardModule`) and Stakeholder catalog cards
 * (`StakeholderCardDefinition`) onto one declarative contract with:
 * - First-class UUID identities for both `WORKSPACE_PAGE` and `ACTION_CARD`
 *   so individual cards can be placed on multiple workspaces, shared across
 *   nonprofits/partners (`live_linked` or `descriptor_only`), or soft-discarded
 *   per workspace without losing audit history.
 * - Explicit confidentiality bounds (`restricted_never_share` never crosses
 *   a bilateral grant, page share, or board hat).
 * - Nonprofit-configurable Important Task Policy enforcing authenticated
 *   verification (never SMS keyword replies) for consequential actions.
 *
 * Pure types and deterministic helpers only. No React, no network I/O, no `any`.
 */
import type { WorkspaceStakeholderKind } from '@api';
import type { CardAccessPolicy } from './cardAccessPolicy';

export type ActionCardAuthority =
  'direct_record_write' | 'governed_suggest' | 'governed_approve' | 'governed_auto';

export type ActionCardConfidentiality = 'standard' | 'restricted_never_share';

export type ActionCardStatus = 'active' | 'discarded' | 'archived';

export type ActionCardShareMode = 'live_linked' | 'descriptor_only';

export type ActionCardShareAccess = 'view' | 'interact';

/**
 * Consequential action classes that ALWAYS require authenticated verification
 * in Mind Light (never SMS keyword replies). Nonprofits can tighten additional
 * operational verbs via `ImportantTaskPolicy.orgOverrides`.
 */
export const NON_BYPASSABLE_IMPORTANT_TASK_KINDS = [
  'money_movement',
  'grant_submission',
  'restricted_fund_release',
  'external_publication',
  'role_or_access_change',
  'destructive_delete',
] as const;

export type NonBypassableImportantTaskKind = (typeof NON_BYPASSABLE_IMPORTANT_TASK_KINDS)[number];

export type OperationalImportantTaskKind =
  | 'donor_gift_record'
  | 'volunteer_shift_confirm'
  | 'csr_match_approve'
  | 'bilateral_share_grant'
  | 'record_export'
  | 'custom_operational';

export type ImportantTaskKind = NonBypassableImportantTaskKind | OperationalImportantTaskKind;

/** First-class UUID identity for an Action Card instance. */
export interface ActionCardIdentity {
  readonly cardId: string;
  readonly contractKey: string;
  readonly ownerPrincipalId: string;
  readonly originCardId: string | null;
  readonly status: ActionCardStatus;
}

/** First-class placement tying a card UUID onto a workspace page UUID. */
export interface ActionCardPlacement {
  readonly placementId: string;
  readonly pageId: string;
  readonly cardId: string;
  readonly discardedAt: string | null;
}

/** First-class individual card share across workspaces, people, or nonprofits. */
export interface ActionCardShare {
  readonly shareId: string;
  readonly cardId: string;
  readonly targetPrincipalOrUserId: string;
  readonly bilateralGrantId: string | null;
  readonly shareMode: ActionCardShareMode;
  readonly accessLevel: ActionCardShareAccess;
}

/** Nonprofit-configurable policy defining which actions require authenticated verification. */
export interface ImportantTaskPolicy {
  /** Additional operational kinds this nonprofit marks as important. */
  readonly extraImportantKinds?: readonly OperationalImportantTaskKind[];
  /** Any action with `estimatedAmountCents` >= threshold requires authenticated verification. */
  readonly amountThresholdCents?: number | null;
  /** Per-action-id overrides (`true` tightens verification; cannot disable non-bypassable kinds). */
  readonly actionOverrides?: Readonly<Record<string, boolean>>;
}

export const DEFAULT_IMPORTANT_TASK_POLICY: ImportantTaskPolicy = Object.freeze({
  extraImportantKinds: ['bilateral_share_grant', 'record_export'] as const,
  amountThresholdCents: 100_000, // $1,000 default threshold for operational money records
  actionOverrides: {},
});

/** Declarative action verb attached to an Action Card. */
export interface ActionCardActionSpec {
  readonly id: string;
  readonly label: string;
  readonly authority: ActionCardAuthority;
  readonly importantTaskKind?: ImportantTaskKind;
  readonly estimatedAmountCents?: number;
  readonly requiredScopes?: readonly string[];
}

export interface VerificationRequirement {
  readonly required: boolean;
  readonly reason: string | null;
}

const NON_BYPASSABLE_SET = new Set<string>(NON_BYPASSABLE_IMPORTANT_TASK_KINDS);

/**
 * Determine whether executing `action` requires an authenticated verification step
 * in Mind Light (never an SMS keyword reply). Non-bypassable important task kinds
 * always return `required: true` regardless of org overrides.
 */
export function requiresAuthenticatedVerification(
  action: ActionCardActionSpec,
  policy: ImportantTaskPolicy = DEFAULT_IMPORTANT_TASK_POLICY,
): VerificationRequirement {
  if (action.importantTaskKind && NON_BYPASSABLE_SET.has(action.importantTaskKind)) {
    return {
      required: true,
      reason: `Non-bypassable important task (${action.importantTaskKind}) requires authenticated verification.`,
    };
  }

  if (action.authority === 'governed_approve') {
    return {
      required: true,
      reason: 'Approval-gated action requires authenticated verification.',
    };
  }

  if (policy.actionOverrides?.[action.id] === true) {
    return {
      required: true,
      reason: `Organization policy requires authenticated verification for "${action.id}".`,
    };
  }

  if (
    action.importantTaskKind &&
    policy.extraImportantKinds?.includes(action.importantTaskKind as OperationalImportantTaskKind)
  ) {
    return {
      required: true,
      reason: `Organization important-task policy requires authenticated verification (${action.importantTaskKind}).`,
    };
  }

  if (
    typeof policy.amountThresholdCents === 'number' &&
    policy.amountThresholdCents >= 0 &&
    typeof action.estimatedAmountCents === 'number' &&
    action.estimatedAmountCents >= policy.amountThresholdCents
  ) {
    return {
      required: true,
      reason: `Amount exceeds organization verification threshold (${policy.amountThresholdCents} cents).`,
    };
  }

  return { required: false, reason: null };
}

/** Single unified contract representing any Action Card across all workspaces. */
export interface ActionCardContract {
  readonly contractKey: string;
  readonly title: string;
  readonly description: string;
  readonly sourceKind: 'nonprofit_module' | 'stakeholder_catalog';
  readonly workspaceKinds: readonly WorkspaceStakeholderKind[];
  readonly roomKey: string;
  readonly requiredScopes: readonly string[];
  readonly confidentiality: ActionCardConfidentiality;
  readonly accessPolicy?: CardAccessPolicy;
  readonly actions: readonly ActionCardActionSpec[];
  readonly philTaskTemplateKey: string | null;
}

/** True when a card placement is live on a workspace page (not soft-discarded). */
export function isPlacementActive(placement: ActionCardPlacement): boolean {
  return placement.discardedAt === null;
}

/** True when a card instance can be shared across orgs/workspaces under `shareMode`. */
export function canShareCard(
  contract: ActionCardContract,
  shareMode: ActionCardShareMode,
): { allowed: boolean; reason: string | null } {
  if (contract.confidentiality === 'restricted_never_share') {
    return {
      allowed: false,
      reason: 'Confidential cards cannot be shared across workspaces or external principals.',
    };
  }
  if (shareMode === 'live_linked' && contract.requiredScopes.length === 0) {
    return {
      allowed: false,
      reason: 'Live-linked card shares require explicit bilateral scopes.',
    };
  }
  return { allowed: true, reason: null };
}
