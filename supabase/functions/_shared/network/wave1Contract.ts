/**
 * Mind Light Connected Platform Wave 1 shared contracts (D-2026-12-06a).
 *
 * Edge mirror of src/features/network/contracts/networkWave1Contract.ts so web
 * and Edge runtimes stay strictly aligned without cross-app relative imports.
 */

export const ORG_STAKEHOLDER_TYPES = ['nonprofit', 'foundation', 'corporation'] as const;
export type OrgStakeholderType = (typeof ORG_STAKEHOLDER_TYPES)[number];

export const ORG_VERIFICATION_TIERS = [
  'unclaimed_shadow',
  'claimed_unverified',
  'verified_ein_domain',
] as const;
export type OrgVerificationTier = (typeof ORG_VERIFICATION_TIERS)[number];

export const SEARCH_SOURCE_TIERS = [
  'mindlight_claimed',
  'irs_bmf_directory',
  'web_shadow_index',
] as const;
export type SearchSourceTier = (typeof SEARCH_SOURCE_TIERS)[number];

export interface UnifiedOrgSearchResult {
  id: string;
  name: string;
  orgType: OrgStakeholderType;
  ein: string | null;
  city: string | null;
  state: string | null;
  domain: string | null;
  missionSummary: string | null;
  sourceTier: SearchSourceTier;
  verificationTier: OrgVerificationTier;
  claimedOrgId: string | null;
  hasPublicDataRoom: boolean;
  matchScore: number;
}

export const DATA_ROOM_ACCESS_TIERS = ['standard', 'grant_addon'] as const;
export type DataRoomAccessTier = (typeof DATA_ROOM_ACCESS_TIERS)[number];

export const DATA_ROOM_STATUSES = ['draft', 'active', 'paused', 'archived'] as const;
export type DataRoomStatus = (typeof DATA_ROOM_STATUSES)[number];

export const DATA_ROOM_SECTION_KEYS = [
  'overview',
  'financials',
  'programs',
  'governance',
  'compliance',
  'impact',
  'grant_attachments',
] as const;
export type DataRoomSectionKey = (typeof DATA_ROOM_SECTION_KEYS)[number];

export const DATA_ROOM_ACCESS_GRANT_STATUSES = ['pending', 'approved', 'revoked'] as const;
export type DataRoomAccessGrantStatus = (typeof DATA_ROOM_ACCESS_GRANT_STATUSES)[number];

export interface FunderDataRoomConfig {
  nonprofitId: string;
  status: DataRoomStatus;
  publicProfileEnabled: boolean;
  standardRoomEnabled: boolean;
  autoApproveVerifiedFunders: boolean;
  allowedSections: DataRoomSectionKey[];
  updatedAt: string;
  createdAt: string;
}

export interface DataRoomAccessGrant {
  id: string;
  nonprofitId: string;
  requesterOrgId: string | null;
  requesterOrgName: string;
  requesterOrgType: OrgStakeholderType;
  requesterEin: string | null;
  verificationTier: OrgVerificationTier;
  accessTier: DataRoomAccessTier;
  grantId: string | null;
  status: DataRoomAccessGrantStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
}

export const WARM_INTRO_STATUSES = [
  'draft',
  'sent',
  'opened',
  'replied',
  'claimed',
  'expired',
] as const;
export type WarmIntroStatus = (typeof WARM_INTRO_STATUSES)[number];

export interface WarmIntroDraft {
  senderOrgId: string;
  targetOrgName: string;
  targetOrgType: OrgStakeholderType;
  targetEin?: string | null;
  targetEmail?: string | null;
  subject: string;
  messageBody: string;
  expiresInDays?: number;
}

export interface WarmIntroThread {
  id: string;
  senderOrgId: string;
  senderUserId: string;
  targetOrgName: string;
  targetOrgType: OrgStakeholderType;
  targetEin: string | null;
  targetEmail: string | null;
  status: WarmIntroStatus;
  subject: string;
  messageBody: string;
  claimedOrgId: string | null;
  expiresAt: string;
  createdAt: string;
}
