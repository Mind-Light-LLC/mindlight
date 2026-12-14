/**
 * Multi-stakeholder principals, multi-hat memberships, bilateral workspace grants,
 * universal principal bridge, shadow counterparty registry, and invite links
 * (Cell 1, D-2026-12-05a; Wave 1 Cell 1A, D-2026-12-06a). Import through this barrel.
 */
export type {
  AcceptStakeholderInviteInput,
  AcceptedStakeholderInvite,
  BilateralGrantStatus,
  BilateralRelationshipKind,
  BilateralWorkspaceGrant,
  CreateStakeholderPrincipalInput,
  CreatedStakeholderPrincipal,
  IssueStakeholderInviteInput,
  IssuedStakeholderInvite,
  PrincipalMembership,
  PrincipalMembershipStatus,
  PrincipalVerificationTier,
  ResolveOrSeedShadowPrincipalInput,
  ShadowPrincipalKind,
  StakeholderInviteLink,
  StakeholderInviteRelationshipKind,
  StakeholderPrincipal,
  StakeholderPrincipalKind,
  StakeholderResult,
  StakeholderRoleTier,
} from './types';
export {
  BILATERAL_RELATIONSHIP_KINDS,
  PRINCIPAL_VERIFICATION_TIERS,
  SHADOW_PRINCIPAL_KINDS,
  STAKEHOLDER_PRINCIPAL_KINDS,
  STAKEHOLDER_ROLE_TIERS,
} from './types';
export {
  createStakeholderPrincipal,
  ensureNonprofitPrincipal,
  listBilateralGrantsForNonprofit,
  listBilateralGrantsForPrincipal,
  listMyPrincipalMemberships,
  resolveOrSeedShadowPrincipal,
  switchDefaultPrincipalMembership,
} from './principalsApi';
export {
  DEFAULT_INVITE_TTL_DAYS,
  MAX_INVITE_TTL_DAYS,
  STAKEHOLDER_INVITE_BASE_URL,
  acceptStakeholderInviteLink,
  buildStakeholderInviteUrl,
  generateStakeholderInviteToken,
  hashStakeholderInviteToken,
  isGrantRelationship,
  issueStakeholderInviteLink,
} from './invitesApi';
