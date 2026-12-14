/**
 * @module api/domains/stakeholderOnboarding/types
 *
 * Types for fast role-door onboarding orchestration across the 6 Mind Light
 * stakeholder doors and structured per-stakeholder Settings persistence inside
 * the `settings:<panel>` modal contract.
 */

export const ROLE_DOOR_KINDS = [
  'nonprofit',
  'board',
  'foundation',
  'corporate',
  'donor',
  'beneficiary',
] as const;

export type RoleDoorKind = (typeof ROLE_DOOR_KINDS)[number];

export type NonNonprofitRoleDoorKind = Exclude<RoleDoorKind, 'nonprofit'>;

export type RoleDoorBootstrapMode = 'ein_claim_onboarding' | 'fast_principal_provision';

export type OnboardingRoleTier = 'owner' | 'admin' | 'approver' | 'member' | 'observer';

export type OnboardingRelationshipKind =
  | 'board_fiduciary'
  | 'foundation_grantee_room'
  | 'corporate_csr_partner'
  | 'donor_stewardship'
  | 'beneficiary_program_pass';

export interface RoleDoorDescriptor {
  door: RoleDoorKind;
  label: string;
  headline: string;
  summary: string;
  ctaLabel: string;
  bootstrapMode: RoleDoorBootstrapMode;
  landingPath: '/onboarding' | '/dashboard';
  requiresEinClaim: boolean;
  defaultRoleTier: OnboardingRoleTier;
  defaultRelationshipKind: OnboardingRelationshipKind | null;
  defaultGrantedScopes: readonly string[];
}

export interface RoleDoorResolution {
  door: RoleDoorKind;
  bootstrapMode: RoleDoorBootstrapMode;
  targetPath: '/onboarding' | '/dashboard';
  requiresEinClaim: boolean;
  trapsInEinClaim: false;
  seedsCsrPolicy: boolean;
  acceptsInviteToken: boolean;
  sanitizedInviteToken: string | null;
  descriptor: RoleDoorDescriptor;
}

export interface ProvisionedPrincipalRecord {
  id: string;
  principal_kind: RoleDoorKind;
  display_name: string;
  slug: string | null;
  linked_nonprofit_id: string | null;
  ein: string | null;
  domain: string | null;
  metadata: Record<string, unknown>;
  created_by: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface ProvisionedMembershipRecord {
  id: string;
  principal_id: string;
  user_id: string;
  role_tier: OnboardingRoleTier;
  title: string | null;
  is_default: boolean;
  status: 'invited' | 'active' | 'revoked';
  created_at?: string;
}

export interface ProvisionedBilateralGrantRecord {
  id: string;
  grantor_nonprofit_id: string;
  grantee_principal_id: string;
  relationship_kind: OnboardingRelationshipKind;
  granted_scopes: string[];
  status: 'pending' | 'active' | 'revoked' | 'expired';
  expires_at: string | null;
  created_by: string | null;
  created_at?: string;
}

export interface ProvisionedCsrPolicyRecord {
  principal_id: string;
  annual_pool_cents: number;
  deployed_cents: number;
  match_ratio: number;
  per_employee_cap_cents: number;
  team_grant_auto_limit_cents: number;
  cover_processing_fees: boolean;
  require_ca_ab488_verified: boolean;
  slack_team_id: string | null;
  mcp_enabled: boolean;
  updated_at?: string;
}

export interface FastRoleDoorProvisionInput {
  door: RoleDoorKind;
  userId: string;
  displayName: string;
  title?: string | null;
  slug?: string | null;
  domain?: string | null;
  ein?: string | null;
  linkedNonprofitId?: string | null;
  inviteToken?: string | null;
  annualPoolCents?: number;
  metadata?: Record<string, unknown>;
  nowIso?: string;
}

export interface FastRoleDoorProvisionResult {
  door: RoleDoorKind;
  bootstrapMode: RoleDoorBootstrapMode;
  landingPath: '/onboarding' | '/dashboard';
  workspaceScopeId: string | null;
  targetNonprofitId: string | null;
  principal: ProvisionedPrincipalRecord | null;
  membership: ProvisionedMembershipRecord | null;
  bilateralGrant: ProvisionedBilateralGrantRecord | null;
  csrPolicy: ProvisionedCsrPolicyRecord | null;
}

export type SettingsModalPanelId =
  | 'org-profile'
  | 'organization-profile'
  | 'team-permissions'
  | 'integrations'
  | 'vault'
  | 'billing'
  | 'security'
  | 'phil-ai'
  | 'support';

export type SettingsLucideIconName =
  | 'Building2'
  | 'User'
  | 'Users'
  | 'Zap'
  | 'KeyRound'
  | 'CreditCard'
  | 'ShieldCheck'
  | 'Sparkles'
  | 'LifeBuoy';

export type StakeholderSettingsGroupKey =
  | 'organization_charter_csr'
  | 'people_multi_hat'
  | 'channels_slack_mcp'
  | 'matching_grant_giving_rules'
  | 'pass_disbursements'
  | 'audit_provenance_privacy';

export interface StakeholderSettingsItemDescriptor {
  panel: SettingsModalPanelId;
  deepLink: `settings:${SettingsModalPanelId}`;
  label: string;
  description: string;
  iconName: SettingsLucideIconName;
  adminOnly: boolean;
}

export interface StakeholderSettingsGroupDescriptor {
  groupKey: StakeholderSettingsGroupKey;
  groupTitle:
    | 'Organization / Charter / CSR Profile'
    | 'People & Multi-Hat Memberships'
    | 'Channels, Slack & MCP Scopes'
    | 'Matching / Grant / Giving Rules'
    | 'Mind Light Pass & Disbursements'
    | 'Audit, Provenance & Privacy';
  stakeholderKind: RoleDoorKind;
  items: StakeholderSettingsItemDescriptor[];
}

export interface FoundationRfpSummaryRecord {
  id: string;
  foundation_principal_id: string;
  title: string;
  program_area: string | null;
  total_pool_cents: number;
  min_award_cents: number;
  max_award_cents: number;
  due_at: string | null;
  status: 'draft' | 'open' | 'reviewing' | 'awarded' | 'closed';
}

export interface BeneficiaryPassSummaryRecord {
  id: string;
  beneficiary_principal_id: string;
  sponsoring_nonprofit_id: string;
  program_label: string;
  allowed_mcc_categories: string[];
  allowance_cents: number;
  remaining_cents: number;
  pass_status: 'staged' | 'active' | 'paused' | 'expired';
  expires_at: string | null;
  zero_pii_attestation: boolean;
}

export interface StakeholderSettingsBundle {
  principal: ProvisionedPrincipalRecord;
  memberships: ProvisionedMembershipRecord[];
  multiHatMemberships: ProvisionedMembershipRecord[];
  bilateralGrants: ProvisionedBilateralGrantRecord[];
  csrPolicy: ProvisionedCsrPolicyRecord | null;
  foundationRfps: FoundationRfpSummaryRecord[];
  passAllowances: BeneficiaryPassSummaryRecord[];
  navGroups: StakeholderSettingsGroupDescriptor[];
}

export interface StakeholderProfilePatchInput {
  principalId: string;
  displayName: string;
  domain?: string | null;
  ein?: string | null;
  metadata?: Record<string, unknown>;
}

export interface CorporateMatchingRulesInput {
  principalId: string;
  annualPoolCents: number;
  matchRatio: number;
  perEmployeeCapCents: number;
  teamGrantAutoLimitCents: number;
  coverProcessingFees: boolean;
  requireCaAb488Verified: boolean;
}

export interface ChannelAndMcpScopesInput {
  principalId: string;
  principalKind: RoleDoorKind;
  slackTeamId?: string | null;
  mcpEnabled: boolean;
  allowedMcpScopes: string[];
  currentMetadata?: Record<string, unknown>;
}
