/**
 * Unified Multi-Stakeholder Data Orchestration barrel (Cell 5, D-2026-12-05a).
 *
 * Integrates:
 * - Dark flag and null-safe workspace scope helpers (`@lib/stakeholderScope`)
 * - Cell 1: Multi-stakeholder principals, memberships, bilateral grants, and invite links
 * - Cell 2: Bilateral clearinghouse (CSR matching, shift holds, grantee rooms, zero-PII passes)
 * - Cell 3: Scope-safe custom workspaces, CSV store inference, card catalog, and Phil envelope
 * - Cell 4: Fast role-door onboarding and per-stakeholder settings persistence
 */

export {
  DASHBOARD_STAKEHOLDER_KINDS,
  LEGACY_DASHBOARD_IDENTITY_TYPES,
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  isDashboardEligibleStakeholder,
  isDashboardStakeholderKind,
  isLegacyDashboardIdentityType,
  normalizeScopeId,
  resolveWorkspaceScope,
  type DashboardEligibilityInput,
  type DashboardStakeholderKind,
  type LegacyDashboardIdentityType,
  type MultiStakeholderOrchestrationFlag,
  type ResolveWorkspaceScopeInput,
  type WorkspaceScope,
  type WorkspaceScopeKind as ResolvedWorkspaceScopeKind,
} from '@lib/stakeholderScope';

export * from './stakeholderPrincipals';
export * from './clearinghouse';
export * from './stakeholderWorkspaces';
export * from './stakeholderOnboarding';

import {
  isDashboardEligibleStakeholder,
  isDashboardStakeholderKind,
  isLegacyDashboardIdentityType,
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  normalizeScopeId,
  resolveWorkspaceScope,
} from '@lib/stakeholderScope';
import { clearinghouseApi } from './clearinghouse';
import { roleDoorOnboardingApi, stakeholderSettingsDataApi } from './stakeholderOnboarding';
import {
  acceptStakeholderInviteLink,
  buildStakeholderInviteUrl,
  createStakeholderPrincipal,
  generateStakeholderInviteToken,
  hashStakeholderInviteToken,
  isGrantRelationship,
  issueStakeholderInviteLink,
  listBilateralGrantsForNonprofit,
  listBilateralGrantsForPrincipal,
  listMyPrincipalMemberships,
  switchDefaultPrincipalMembership,
} from './stakeholderPrincipals';
import {
  STAKEHOLDER_CARD_CATALOG,
  buildViewerPrincipalEnvelope,
  envelopeToPhilSignals,
  findStakeholderRoom,
  resolveRoomLayout,
  roomsForStakeholder,
  stakeholderWorkspacesApi,
} from './stakeholderWorkspaces';

export const stakeholderPrincipalsApi = {
  listMyPrincipalMemberships,
  createStakeholderPrincipal,
  switchDefaultPrincipalMembership,
  listBilateralGrantsForPrincipal,
  listBilateralGrantsForNonprofit,
  issueStakeholderInviteLink,
  acceptStakeholderInviteLink,
  generateStakeholderInviteToken,
  hashStakeholderInviteToken,
  buildStakeholderInviteUrl,
  isGrantRelationship,
};

export const stakeholderOrchestrationApi = {
  flag: MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  scope: {
    resolveWorkspaceScope,
    isDashboardEligibleStakeholder,
    isDashboardStakeholderKind,
    isLegacyDashboardIdentityType,
    normalizeScopeId,
  },
  principals: stakeholderPrincipalsApi,
  clearinghouse: clearinghouseApi,
  workspaces: stakeholderWorkspacesApi,
  onboarding: roleDoorOnboardingApi,
  settings: stakeholderSettingsDataApi,
  cardCatalog: {
    catalog: STAKEHOLDER_CARD_CATALOG,
    roomsForStakeholder,
    findStakeholderRoom,
    resolveRoomLayout,
  },
  philEnvelope: {
    buildViewerPrincipalEnvelope,
    envelopeToPhilSignals,
  },
};
