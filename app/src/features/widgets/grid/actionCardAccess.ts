/**
 * Unified Action Card Access & Verification Evaluator (Phase 2).
 *
 * Enforces one consistent, fail-closed access gate across Nonprofit workspaces,
 * Stakeholder workspaces (Foundation, Corporate CSR, Board, Individual/Donor,
 * Beneficiary), and shared cross-org workspaces/cards.
 *
 * Pure logic only. No React, no network I/O, no `any`.
 */
import type { WorkspaceStakeholderKind } from '@api';
import { evaluateCardAccessPolicy, type CardAccessDecision } from './cardAccessPolicy';
import type { CardViewer } from './cardVisibility';
import {
  DEFAULT_IMPORTANT_TASK_POLICY,
  isPlacementActive,
  requiresAuthenticatedVerification,
  type ActionCardActionSpec,
  type ActionCardContract,
  type ActionCardPlacement,
  type ActionCardShare,
  type ImportantTaskPolicy,
} from './actionCardContract';

export interface ActionCardViewerContext {
  readonly principalKind: WorkspaceStakeholderKind;
  readonly principalId: string | null;
  readonly cardViewer?: CardViewer;
  /** True when the viewer is accessing this card via a cross-org bilateral grant or external share. */
  readonly isExternalShare: boolean;
  /** Live scopes granted by the card's owner principal (empty for ungranted external viewers). */
  readonly grantedScopes: readonly string[];
  /** Optional active share record when this specific card UUID was shared individually. */
  readonly cardShare?: ActionCardShare | null;
  /** Optional placement record to check soft-discard status on the current workspace page. */
  readonly placement?: ActionCardPlacement | null;
}

export type UnifiedCardDenialReason =
  | 'placement_discarded'
  | 'confidential_never_share'
  | 'workspace_kind_not_permitted'
  | 'missing_bilateral_scope'
  | 'card_policy_denied';

export interface ActionCardAccessResult {
  readonly allowed: boolean;
  readonly reason: UnifiedCardDenialReason | null;
  readonly message: string | null;
  readonly readOnly: boolean;
  readonly allowedActionIds: readonly string[];
  readonly verificationRequiredActionIds: readonly string[];
  readonly cardPolicyDecision: CardAccessDecision | null;
}

function hasAllScopes(required: readonly string[], granted: readonly string[]): boolean {
  if (required.length === 0) return true;
  const grantSet = new Set(granted);
  return required.every((scope) => grantSet.has(scope));
}

function evaluateActions(
  actions: readonly ActionCardActionSpec[],
  readOnly: boolean,
  viewer: ActionCardViewerContext,
  policy: ImportantTaskPolicy,
): { allowedActionIds: string[]; verificationRequiredActionIds: string[] } {
  if (readOnly) {
    return { allowedActionIds: [], verificationRequiredActionIds: [] };
  }
  const allowedActionIds: string[] = [];
  const verificationRequiredActionIds: string[] = [];

  for (const action of actions) {
    if (viewer.isExternalShare && action.requiredScopes && action.requiredScopes.length > 0) {
      if (!hasAllScopes(action.requiredScopes, viewer.grantedScopes)) {
        continue;
      }
    }
    allowedActionIds.push(action.id);
    if (requiresAuthenticatedVerification(action, policy).required) {
      verificationRequiredActionIds.push(action.id);
    }
  }
  return { allowedActionIds, verificationRequiredActionIds };
}

/**
 * Evaluate whether `viewer` may render and act on `contract` under `policy`.
 * Fails closed on discarded placements, confidential external shares, missing
 * bilateral scopes, or underlying `CardAccessPolicy` denials.
 */
export function evaluateActionCardAccess(
  contract: ActionCardContract,
  viewer: ActionCardViewerContext,
  policy: ImportantTaskPolicy = DEFAULT_IMPORTANT_TASK_POLICY,
): ActionCardAccessResult {
  if (viewer.placement && !isPlacementActive(viewer.placement)) {
    return {
      allowed: false,
      reason: 'placement_discarded',
      message: 'This card was discarded from this workspace.',
      readOnly: true,
      allowedActionIds: [],
      verificationRequiredActionIds: [],
      cardPolicyDecision: null,
    };
  }

  // Confidential records (survivor/client PII) never cross external shares or board hats.
  if (
    contract.confidentiality === 'restricted_never_share' &&
    (viewer.isExternalShare || viewer.principalKind === 'board' || Boolean(viewer.cardShare))
  ) {
    return {
      allowed: false,
      reason: 'confidential_never_share',
      message: 'Confidential cards cannot be accessed through external shares or board seats.',
      readOnly: true,
      allowedActionIds: [],
      verificationRequiredActionIds: [],
      cardPolicyDecision: null,
    };
  }

  const hasLiveShare =
    viewer.cardShare?.shareMode === 'live_linked' && Boolean(viewer.cardShare.bilateralGrantId);

  if (!contract.workspaceKinds.includes(viewer.principalKind) && !hasLiveShare) {
    return {
      allowed: false,
      reason: 'workspace_kind_not_permitted',
      message: `This card is not available in ${viewer.principalKind} workspaces without a bilateral share.`,
      readOnly: true,
      allowedActionIds: [],
      verificationRequiredActionIds: [],
      cardPolicyDecision: null,
    };
  }

  if (viewer.isExternalShare && !hasAllScopes(contract.requiredScopes, viewer.grantedScopes)) {
    return {
      allowed: false,
      reason: 'missing_bilateral_scope',
      message: 'Missing required bilateral workspace grant scopes for this card.',
      readOnly: true,
      allowedActionIds: [],
      verificationRequiredActionIds: [],
      cardPolicyDecision: null,
    };
  }

  let cardPolicyDecision: CardAccessDecision | null = null;
  let readOnly = viewer.cardShare?.accessLevel === 'view';

  if (contract.accessPolicy && viewer.cardViewer) {
    cardPolicyDecision = evaluateCardAccessPolicy(contract.accessPolicy, viewer.cardViewer);
    if (!cardPolicyDecision.allowed) {
      return {
        allowed: false,
        reason: 'card_policy_denied',
        message: cardPolicyDecision.message ?? 'Access denied by card policy.',
        readOnly: true,
        allowedActionIds: [],
        verificationRequiredActionIds: [],
        cardPolicyDecision,
      };
    }
    if (cardPolicyDecision.readOnly) {
      readOnly = true;
    }
  }

  const { allowedActionIds, verificationRequiredActionIds } = evaluateActions(
    contract.actions,
    readOnly,
    viewer,
    policy,
  );

  return {
    allowed: true,
    reason: null,
    message: null,
    readOnly,
    allowedActionIds,
    verificationRequiredActionIds,
    cardPolicyDecision,
  };
}
