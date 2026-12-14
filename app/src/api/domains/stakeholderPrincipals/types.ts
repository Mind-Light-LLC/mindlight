/**
 * Multi-stakeholder principals, multi-hat memberships, bilateral workspace grants and
 * invite links (Cell 1, D-2026-12-05a, dark behind multi_stakeholder_orchestration_v1;
 * Wave 1 Cell 1A universal principal bridge & shadow registry, D-2026-12-06a).
 *
 * Schema:
 *   - supabase/migrations/20261205210100_multi_stakeholder_principals_and_grants.sql
 *   - supabase/migrations/20261209175841_universal_principal_bridge_and_shadow_registry.sql
 * `public.nonprofits.id` is text, so every nonprofit id here is a plain string, and
 * `linkedNonprofitId` is null for every principal that is not a linked nonprofit.
 */

export const STAKEHOLDER_PRINCIPAL_KINDS = [
  'nonprofit',
  'board',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
] as const;
export type StakeholderPrincipalKind = (typeof STAKEHOLDER_PRINCIPAL_KINDS)[number];

export const SHADOW_PRINCIPAL_KINDS = ['nonprofit', 'foundation', 'corporate'] as const;
export type ShadowPrincipalKind = (typeof SHADOW_PRINCIPAL_KINDS)[number];

export const PRINCIPAL_VERIFICATION_TIERS = [
  'unclaimed_shadow',
  'claimed_unverified',
  'verified_ein_domain',
] as const;
export type PrincipalVerificationTier = (typeof PRINCIPAL_VERIFICATION_TIERS)[number];

export const STAKEHOLDER_ROLE_TIERS = ['owner', 'admin', 'approver', 'member', 'observer'] as const;
export type StakeholderRoleTier = (typeof STAKEHOLDER_ROLE_TIERS)[number];

export const BILATERAL_RELATIONSHIP_KINDS = [
  'board_fiduciary',
  'foundation_grantee_room',
  'corporate_csr_partner',
  'donor_stewardship',
  'beneficiary_program_pass',
] as const;
export type BilateralRelationshipKind = (typeof BILATERAL_RELATIONSHIP_KINDS)[number];

/** Invite links may also add the acceptor to the issuing principal as a member. */
export type StakeholderInviteRelationshipKind = BilateralRelationshipKind | 'principal_membership';

export type PrincipalMembershipStatus = 'invited' | 'active' | 'revoked';
export type BilateralGrantStatus = 'pending' | 'active' | 'revoked' | 'expired';

export interface StakeholderPrincipal {
  id: string;
  principalKind: StakeholderPrincipalKind;
  displayName: string;
  slug: string | null;
  linkedNonprofitId: string | null;
  ein: string | null;
  domain: string | null;
  metadata: Record<string, unknown>;
  verificationTier?: PrincipalVerificationTier;
  legalName?: string | null;
  jurisdictionCode?: string;
  vettingSnapshot?: Record<string, unknown>;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrincipalMembership {
  id: string;
  principalId: string;
  userId: string;
  roleTier: StakeholderRoleTier;
  title: string | null;
  isDefault: boolean;
  status: PrincipalMembershipStatus;
  createdAt: string;
  /** The principal this hat belongs to, when the caller's RLS returned it. */
  principal: StakeholderPrincipal | null;
}

export interface BilateralWorkspaceGrant {
  id: string;
  grantorNonprofitId: string;
  granteePrincipalId: string;
  relationshipKind: BilateralRelationshipKind;
  grantedScopes: string[];
  status: BilateralGrantStatus;
  expiresAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

export interface StakeholderInviteLink {
  id: string;
  tokenHash: string;
  issuerNonprofitId: string | null;
  issuerPrincipalId: string | null;
  targetPrincipalKind: StakeholderPrincipalKind;
  relationshipKind: StakeholderInviteRelationshipKind;
  grantedScopes: string[];
  invitedEmail: string | null;
  acceptedBy: string | null;
  acceptedPrincipalId: string | null;
  acceptedAt: string | null;
  expiresAt: string;
  createdAt: string;
}

/** Errors are returned, never thrown, and never turned into rows. */
export interface StakeholderResult<T> {
  data: T;
  error: Error | null;
}

export interface CreateStakeholderPrincipalInput {
  principalKind: StakeholderPrincipalKind;
  displayName: string;
  legalName?: string | null;
  slug?: string | null;
  /** Only a nonprofit admin may link; RLS rejects anyone else. Null for non-nonprofits. */
  linkedNonprofitId?: string | null;
  ein?: string | null;
  domain?: string | null;
  jurisdictionCode?: string;
  metadata?: Record<string, unknown>;
  title?: string | null;
  /** Make the new owner membership the caller's default hat. */
  makeDefault?: boolean;
}

export interface ResolveOrSeedShadowPrincipalInput {
  principalKind: ShadowPrincipalKind;
  displayName: string;
  legalName?: string | null;
  ein?: string | null;
  domain?: string | null;
  jurisdictionCode?: string;
}

export interface CreatedStakeholderPrincipal {
  principal: StakeholderPrincipal;
  membership: PrincipalMembership;
}

export interface IssueStakeholderInviteInput {
  issuerNonprofitId?: string | null;
  issuerPrincipalId?: string | null;
  targetPrincipalKind: StakeholderPrincipalKind;
  relationshipKind: StakeholderInviteRelationshipKind;
  grantedScopes?: string[];
  invitedEmail?: string | null;
  /** 1 to 30 days; defaults to 7. */
  expiresInDays?: number;
}

export interface IssuedStakeholderInvite {
  invite: StakeholderInviteLink;
  /** Raw token. Shown once; only its SHA-256 hash is stored. */
  token: string;
  inviteUrl: string;
}

export interface AcceptStakeholderInviteInput {
  token: string;
  /** Required for nonprofit-issued invites: a principal the caller owns or administers. */
  principalId?: string | null;
}

export interface AcceptedStakeholderInvite {
  inviteId: string;
  principalId: string | null;
  grantId: string | null;
  relationshipKind: StakeholderInviteRelationshipKind;
  grantedScopes: string[];
  alreadyAccepted: boolean;
}
