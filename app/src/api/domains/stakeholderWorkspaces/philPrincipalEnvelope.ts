/**
 * Phil principal context envelope.
 *
 * Builds the typed, null-safe description of who is looking at which room so
 * Phil's signals can be fed from outside `src/features/phil/**`. The envelope
 * never carries record data: only ids, the role tier, the room, the card keys
 * on screen, and the scopes a bilateral grant allows. Scope precedence matches
 * `resolveWorkspaceScope` in `@lib/stakeholderScope` (target nonprofit, then
 * own nonprofit, then principal), so a principal with no nonprofit still gets a
 * usable scope instead of a crash.
 */

import {
  findStakeholderRoom,
  resolveRoomLayout,
  roomsForStakeholder,
} from './stakeholderCardCatalog';
import {
  WORKSPACE_ROLE_TIERS,
  WORKSPACE_STAKEHOLDER_KINDS,
  type CardSizeSpan,
  type WorkspaceRoleTier,
  type WorkspaceStakeholderKind,
} from './types';

export type EnvelopeScopeKind = 'nonprofit' | 'principal' | 'none';

/**
 * Backbone world-model capability names exposed per stakeholder hat.
 * Strictly isolated by hat so donor, beneficiary, and other hats never
 * receive nonprofit CRM, foundation GMS, or corporate CSR capabilities.
 */
export const BACKBONE_CAPABILITIES_BY_HAT: Readonly<
  Partial<Record<WorkspaceStakeholderKind, readonly string[]>>
> = Object.freeze({
  nonprofit: Object.freeze([
    'list_crm_organizations',
    'list_donation_credits',
    'list_crm_pledges',
    'get_constituent_rollups',
    'stage_crm_duplicate_merge',
    'list_foundation_rfp_submissions',
    'list_foundation_grant_awards',
    'list_foundation_grant_tranches',
    'list_connector_email_drops',
    'check_nonprofit_vetting_standing',
  ]),
  foundation: Object.freeze([
    'list_foundation_rfp_submissions',
    'list_foundation_grant_awards',
    'list_foundation_grant_tranches',
    'list_foundation_advised_funds',
    'get_foundation_payout_pace',
    'stage_foundation_tranche_release',
    'list_connector_email_drops',
    'check_nonprofit_vetting_standing',
  ]),
  corporate: Object.freeze([
    'list_corporate_employee_roster',
    'list_corporate_match_requests',
    'list_corporate_payout_batches',
    'list_corporate_volunteer_logs',
    'list_connector_email_drops',
    'check_nonprofit_vetting_standing',
    'stage_corporate_payout_batch',
  ]),
});

export function resolveBackboneCapabilitiesForHat(kind: WorkspaceStakeholderKind): string[] {
  const caps = BACKBONE_CAPABILITIES_BY_HAT[kind];
  return caps ? [...caps] : [];
}

export interface ViewerPrincipalEnvelope {
  principalKind: WorkspaceStakeholderKind;
  principalId: string | null;
  workspaceScopeId: string | null;
  scopeKind: EnvelopeScopeKind;
  targetNonprofitId: string | null;
  roleTier: WorkspaceRoleTier;
  activeRoom: string;
  visibleCardKeys: string[];
  grantedScopes: string[];
  backboneCapabilities: string[];
  nullNonprofitSafe: true;
}

export interface ViewerPrincipalEnvelopeInput {
  principalKind?: string | null;
  principalId?: string | null;
  nonprofitId?: string | null;
  targetNonprofitId?: string | null;
  roleTier?: string | null;
  activeRoom?: string | null;
  /** Persisted layout rows for the active room, if any were loaded. */
  layouts?: ReadonlyArray<{
    cardKey: string;
    sizeSpan: CardSizeSpan;
    positionIndex: number;
    hidden: boolean;
  }> | null;
  grantedScopes?: readonly string[] | null;
}

const SCOPE_TOKEN_RE = /^[a-z0-9][a-z0-9_.:-]{0,63}$/;

function cleanId(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function toKind(value: string | null | undefined, hasNonprofit: boolean): WorkspaceStakeholderKind {
  const lowered = typeof value === 'string' ? value.trim().toLowerCase() : '';
  const known = (WORKSPACE_STAKEHOLDER_KINDS as readonly string[]).includes(lowered);
  if (known) return lowered as WorkspaceStakeholderKind;
  return hasNonprofit ? 'nonprofit' : 'donor';
}

/** Unknown tiers fall to `observer`, the least privileged tier. */
function toRoleTier(value: string | null | undefined): WorkspaceRoleTier {
  const lowered = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return (WORKSPACE_ROLE_TIERS as readonly string[]).includes(lowered)
    ? (lowered as WorkspaceRoleTier)
    : 'observer';
}

function cleanScopes(scopes: readonly string[] | null | undefined): string[] {
  if (!scopes) return [];
  const kept = new Set<string>();
  for (const scope of scopes) {
    const token = typeof scope === 'string' ? scope.trim().toLowerCase() : '';
    if (SCOPE_TOKEN_RE.test(token)) kept.add(token);
  }
  return [...kept].sort();
}

export function buildViewerPrincipalEnvelope(
  input: ViewerPrincipalEnvelopeInput,
): ViewerPrincipalEnvelope {
  const principalId = cleanId(input.principalId);
  const nonprofitId = cleanId(input.nonprofitId);
  const targetNonprofitId = cleanId(input.targetNonprofitId);
  const effectiveNonprofit = targetNonprofitId ?? nonprofitId;
  const principalKind = toKind(input.principalKind, effectiveNonprofit !== null);

  let workspaceScopeId: string | null = null;
  let scopeKind: EnvelopeScopeKind = 'none';
  if (effectiveNonprofit) {
    workspaceScopeId = effectiveNonprofit;
    scopeKind = 'nonprofit';
  } else if (principalId) {
    workspaceScopeId = principalId;
    scopeKind = 'principal';
  }

  const requestedRoom = cleanId(input.activeRoom);
  const roomDef =
    (requestedRoom ? findStakeholderRoom(principalKind, requestedRoom) : null) ??
    roomsForStakeholder(principalKind)[0] ??
    null;
  const visibleCardKeys = roomDef
    ? resolveRoomLayout(roomDef, input.layouts ?? [])
        .filter((c) => !c.hidden)
        .map((c) => c.definition.key)
    : [];

  return {
    principalKind,
    principalId,
    workspaceScopeId,
    scopeKind,
    targetNonprofitId,
    roleTier: toRoleTier(input.roleTier),
    activeRoom: roomDef?.key ?? 'home',
    visibleCardKeys,
    grantedScopes: cleanScopes(input.grantedScopes),
    backboneCapabilities: resolveBackboneCapabilitiesForHat(principalKind),
    nullNonprofitSafe: true,
  };
}

export type PhilEnvelopeSignals = Readonly<Record<string, string | boolean | readonly string[]>>;

/**
 * Flat, frozen signal record for Phil's context assembly. Ids that are null
 * are omitted rather than sent as empty strings.
 */
export function envelopeToPhilSignals(envelope: ViewerPrincipalEnvelope): PhilEnvelopeSignals {
  const signals: Record<string, string | boolean | readonly string[]> = {
    viewer_principal_kind: envelope.principalKind,
    viewer_role_tier: envelope.roleTier,
    viewer_scope_kind: envelope.scopeKind,
    viewer_active_room: envelope.activeRoom,
    viewer_visible_cards: Object.freeze([...envelope.visibleCardKeys]),
    viewer_granted_scopes: Object.freeze([...envelope.grantedScopes]),
    viewer_backbone_capabilities: Object.freeze([...envelope.backboneCapabilities]),
    viewer_null_nonprofit_safe: envelope.nullNonprofitSafe,
  };
  if (envelope.principalId) signals.viewer_principal_id = envelope.principalId;
  if (envelope.workspaceScopeId) signals.viewer_workspace_scope_id = envelope.workspaceScopeId;
  if (envelope.targetNonprofitId) signals.viewer_target_nonprofit_id = envelope.targetNonprofitId;
  return Object.freeze(signals);
}
