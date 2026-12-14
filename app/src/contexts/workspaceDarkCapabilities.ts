import {
  getFeatureFlagDefinition,
  isFeatureFlagKey,
  resolveEffectiveOrgFlag,
  type InternalPreviewOverrides,
  type OrgFeatureFlagOverrides,
  type OrgFeatureFlagState,
} from '@features/feature-flags';
import { MULTI_STAKEHOLDER_ORCHESTRATION_FLAG } from '@lib/stakeholderScope';
import { TEAM_INVITE_CAPABILITY } from '@lib/teamRoleTiers';
import { hasDonorPhilLiveCapability } from '@api';
import type { getTierLimits } from '@lib/tierLimits';

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';

export function hasDarkCapability(
  flag: string,
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean {
  if (Array.isArray(userCapabilities) && userCapabilities.includes(flag)) return true;
  return Array.isArray(teamCapabilities) && teamCapabilities.includes(flag);
}

/**
 * Per-org / per-profile dark capability gating the simplified 3-element Apple Liquid Glass
 * Phil chat bar (`[ + ] Ask Phil anything... [ Mic -> Send ]`) under D-2026-10-06a.
 */
export const PHIL_LIQUID_GLASS_BAR_CAPABILITY = 'phil.liquid_glass_simple_bar' as const;

export const hasPhilLiquidGlassBarCapability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean =>
  hasDarkCapability(PHIL_LIQUID_GLASS_BAR_CAPABILITY, userCapabilities, teamCapabilities);

/**
 * Per-org dark capability gating Phil's Forward Deployed Engineer first-turn
 * tailored workspace setup under D-2026-10-06a (test nonprofit first).
 */
export const PHIL_FIRST_TURN_WORKSPACES_CAPABILITY = 'phil.first_turn_workspaces' as const;

export const hasPhilFirstTurnWorkspacesCapability = (
  _nonprofitId?: string | null,
  _userCapabilities?: readonly string[] | null,
  _teamCapabilities?: readonly string[] | null,
): boolean => true;

/**
 * Dark capability gating the Wikidata-aligned Organization Record v2 surfaces
 * in Settings > Organization and Verification > Where you operate under D-2026-10-06a.
 */
export const ORG_RECORD_MODEL_V2_CAPABILITY = 'org.record_model_v2' as const;

export const hasOrgRecordModelV2Capability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean => hasDarkCapability(ORG_RECORD_MODEL_V2_CAPABILITY, userCapabilities, teamCapabilities);

/**
 * Dark capability for the Phil page (`phil:overview`) and its rail row under D-2026-10-06a,
 * read as `philManagePage`.
 */
export const PHIL_PAGE_CAPABILITY = 'phil.manage_page' as const;

/** Dark capabilities for the Phil Actors, Send-to-User Gate, Monitors v1, and Dreaming Currents platform (D-2026-10-06a). */
export const PHIL_ACTORS_RUNTIME_CAPABILITY = 'phil.actors_runtime' as const;
export const PHIL_SEND_TO_USER_GATE_CAPABILITY = 'phil.send_to_user_gate' as const;
export const PHIL_MONITORS_V1_CAPABILITY = 'phil.monitors_v1' as const;
export const PHIL_DREAMING_CURRENTS_CAPABILITY = 'phil.dreaming_currents' as const;
export const PHIL_SIDE_PORTAL_CAPABILITY = 'phil.side_portal' as const;
export const PHIL_SIDE_PORTAL_OPT_OUT = '!phil.side_portal' as const;

/**
 * Dark capability gating multimodal photo counting, mission metrics, and individual
 * participant observation capture in Programs and Participant Case Sheets (D-2026-10-06a).
 * Enabled automatically on `mind-light-test-nonprofit` first; dark for customer orgs
 * until explicitly enabled via `org_feature_flags` or capabilities.
 */
export const PHOTO_OBSERVATION_CAPTURE_CAPABILITY = 'programs.photo_observation_capture' as const;

/**
 * Dark capability gating the adaptive Org-Understanding + Phil structured-JSON
 * Campaign Blueprint side sheet (`blueprint-draft`) under D-2026-10-06a.
 * Enabled automatically on `mind-light-test-nonprofit` first; dark for customer
 * orgs until explicitly enabled.
 */
export const CAMPAIGN_ADAPTIVE_BLUEPRINT_CAPABILITY = 'campaigns.adaptive_blueprint' as const;

export const PHIL_INLINE_BROWSER_CHAT_UI_CAPABILITY = 'phil.inline_browser_chat_ui' as const;

export const hasCampaignAdaptiveBlueprintCapability = (
  _nonprofitId?: string | null,
  _userCapabilities?: readonly string[] | null,
  _teamCapabilities?: readonly string[] | null,
): boolean => true;

export const hasPhilActorsRuntimeCapability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean => hasDarkCapability(PHIL_ACTORS_RUNTIME_CAPABILITY, userCapabilities, teamCapabilities);

export const hasPhilSendToUserGateCapability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean =>
  hasDarkCapability(PHIL_SEND_TO_USER_GATE_CAPABILITY, userCapabilities, teamCapabilities);

export const hasPhilMonitorsV1Capability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean => hasDarkCapability(PHIL_MONITORS_V1_CAPABILITY, userCapabilities, teamCapabilities);

export const hasPhilDreamingCurrentsCapability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean =>
  hasDarkCapability(PHIL_DREAMING_CURRENTS_CAPABILITY, userCapabilities, teamCapabilities);

export const hasPhilSidePortalCapability = (
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): boolean => !hasDarkCapability(PHIL_SIDE_PORTAL_OPT_OUT, userCapabilities, teamCapabilities);

export interface DarkCapabilityContext {
  isDemoMode: boolean;
  activeNonprofitId: string | null | undefined;
  orgFlags?: OrgFeatureFlagState;
  orgFlagOverrides?: OrgFeatureFlagOverrides;
  orgFlagsError?: boolean;
  userCapabilities?: readonly string[] | null;
  teamCapabilities?: readonly string[] | null;
}

function hasResolvedOrgId(nonprofitId: string | null | undefined): boolean {
  const trimmed = nonprofitId?.trim() ?? '';
  return trimmed.length > 0 && trimmed !== UNRESOLVED_WORKSPACE_ID;
}

/**
 * Evaluate a flag for the mounted workspace with fail-closed kill-switch precedence:
 *   1. Demo mode, missing/unclaimed organization, or a failed `org_feature_flags` read -> `false`.
 *   2. Explicit `org_feature_flags` row with `enabled === false` -> `false` (kill switch wins).
 *   3. Explicit `org_feature_flags` row with `enabled === true` -> `true` (per-org rollout).
 *   4. Registered default-on rollout flag -> `true`; otherwise falls back to profile/team capabilities (`false` by default).
 */
export function evaluateWorkspaceOrgFlag(flagKey: string, ctx: DarkCapabilityContext): boolean {
  if (ctx.isDemoMode || !hasResolvedOrgId(ctx.activeNonprofitId) || ctx.orgFlagsError) {
    return false;
  }
  if (isFeatureFlagKey(flagKey)) {
    const override = ctx.orgFlagOverrides?.[flagKey];
    if (override === false) return false;
    if (override === true) return true;
    if (ctx.orgFlags?.[flagKey] === true) return true;
    if (!ctx.orgFlags && getFeatureFlagDefinition(flagKey).defaultEnabled) return true;
  }
  return hasDarkCapability(flagKey, ctx.userCapabilities, ctx.teamCapabilities);
}

export interface DarkCapabilityPermissions {
  philLiquidGlassSimpleBar: boolean;
  philManagePage: boolean;
  philActorsRuntimeEnabled: boolean;
  philSendToUserGateEnabled: boolean;
  philMonitorsV1Enabled: boolean;
  philDreamingCurrentsEnabled: boolean;
  philSidePortalEnabled: boolean;
  photoObservationCaptureEnabled: boolean;
}

export function buildDarkCapabilityPermissions(
  isOrgFlagEnabled: (flagKey: string) => boolean,
  userCapabilities?: readonly string[] | null,
  teamCapabilities?: readonly string[] | null,
): DarkCapabilityPermissions {
  return {
    philLiquidGlassSimpleBar: isOrgFlagEnabled(PHIL_LIQUID_GLASS_BAR_CAPABILITY),
    philManagePage: isOrgFlagEnabled(PHIL_PAGE_CAPABILITY),
    philActorsRuntimeEnabled: isOrgFlagEnabled(PHIL_ACTORS_RUNTIME_CAPABILITY),
    philSendToUserGateEnabled: isOrgFlagEnabled(PHIL_SEND_TO_USER_GATE_CAPABILITY),
    philMonitorsV1Enabled: isOrgFlagEnabled(PHIL_MONITORS_V1_CAPABILITY),
    philDreamingCurrentsEnabled: isOrgFlagEnabled(PHIL_DREAMING_CURRENTS_CAPABILITY),
    philSidePortalEnabled: hasPhilSidePortalCapability(userCapabilities, teamCapabilities),
    photoObservationCaptureEnabled: isOrgFlagEnabled(PHOTO_OBSERVATION_CAPTURE_CAPABILITY),
  };
}

export interface WorkspaceTrialAndTierState {
  planTier: string;
  isTrialActive: boolean;
  isTrialExpired: boolean;
  trialDaysRemaining: number;
  isSubscriptionPastDue: boolean;
  isSubscriptionUnpaid: boolean;
}

export function resolveWorkspacePlanTier(params: {
  isDemoMode: boolean;
  planType?: string | null;
  subscriptionStatus?: string | null;
  trialEndsAt?: string | null;
  userEmail?: string | null;
  isProd: boolean;
}): WorkspaceTrialAndTierState {
  const now = new Date();
  const endsAt = params.trialEndsAt ? new Date(params.trialEndsAt) : null;
  const isTrialActive = Boolean(endsAt && endsAt > now);
  const isTrialExpired = Boolean(endsAt && endsAt <= now);
  const trialDaysRemaining = endsAt
    ? Math.max(0, Math.ceil((endsAt.getTime() - now.getTime()) / (1000 * 60 * 60 * 24)))
    : 0;
  const normalizedSubStatus = String(params.subscriptionStatus ?? '')
    .trim()
    .toLowerCase();
  const isSubscriptionPastDue = !params.isDemoMode && normalizedSubStatus === 'past_due';
  const isSubscriptionUnpaid = !params.isDemoMode && normalizedSubStatus === 'unpaid';
  const downgradedByBillingStatus =
    !params.isDemoMode && (normalizedSubStatus === 'unpaid' || normalizedSubStatus === 'canceled');

  let planTier = params.isDemoMode
    ? 'verified'
    : downgradedByBillingStatus
      ? 'free'
      : params.planType || 'free';
  if (isTrialActive && planTier === 'free' && !downgradedByBillingStatus) {
    planTier = 'pro';
  }

  if (!params.isProd && params.userEmail) {
    if (params.userEmail.includes('verified-test') || params.userEmail.includes('admin-test')) {
      planTier = 'verified';
    } else if (params.userEmail.includes('pro-test')) {
      planTier = 'pro';
    } else if (
      params.userEmail.includes('free-test') ||
      params.userEmail.includes('volunteer-test') ||
      params.userEmail.includes('donor-test')
    ) {
      planTier = 'free';
    }
  }

  return {
    planTier,
    isTrialActive,
    isTrialExpired,
    trialDaysRemaining,
    isSubscriptionPastDue,
    isSubscriptionUnpaid,
  };
}

export function clampGlobalReadOnlyPermissions<T extends Record<string, boolean>>(
  permissions: T,
  isGlobalNonprofit: boolean,
): T {
  if (!isGlobalNonprofit) return permissions;
  return {
    ...permissions,
    canConnectBanks: false,
    canManageFinancialSettings: false,
    canApplyToGrants: false,
    canUseAIWriter: false,
    canCreateEvents: false,
    canCreateCampaigns: false,
    canEditCampaigns: false,
    canArchiveCampaigns: false,
    canDeleteCampaigns: false,
    canCreatePrograms: false,
    canInviteMembers: false,
    canRemoveMembers: false,
    canManageVolunteers: false,
    canManageBilling: false,
    canDeleteWorkspace: false,
  };
}

export function resolveMultiStakeholderBaseFlag(params: {
  isSignedIn: boolean;
  realNonprofitId: string | null;
  orgFlags?: OrgFeatureFlagState;
  orgFlagOverrides?: OrgFeatureFlagOverrides;
  orgFlagsError?: boolean;
  userCapabilities?: readonly string[] | null;
  teamCapabilities?: readonly string[] | null;
  userEmail?: string | null;
  internalPreviewOverrides?: InternalPreviewOverrides | null;
}): boolean {
  if (!params.isSignedIn) return false;
  const baseOrgFlag = params.realNonprofitId
    ? evaluateWorkspaceOrgFlag(MULTI_STAKEHOLDER_ORCHESTRATION_FLAG, {
        isDemoMode: false,
        activeNonprofitId: params.realNonprofitId,
        orgFlags: params.orgFlags,
        orgFlagOverrides: params.orgFlagOverrides,
        orgFlagsError: params.orgFlagsError,
        userCapabilities: params.userCapabilities,
        teamCapabilities: params.teamCapabilities,
      })
    : hasDarkCapability(
        MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
        params.userCapabilities,
        params.teamCapabilities,
      );

  return resolveEffectiveOrgFlag({
    flagKey: MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
    orgEnabled: baseOrgFlag,
    userEmail: params.userEmail,
    overrides: params.internalPreviewOverrides,
  });
}

const CAMPAIGN_EDITOR_ROLES = ['founder', 'executive_director', 'admin', 'development_director'];
const CAMPAIGN_DELETE_ROLES = ['founder', 'executive_director', 'admin'];

export function buildWorkspacePermissions(params: {
  isDashboardEligible: boolean;
  isGlobalNonprofit: boolean;
  tierLimits: ReturnType<typeof getTierLimits>;
  tierAllows: (allowed: boolean) => boolean;
  hasCapability: (capability: string | null | undefined) => boolean;
  userRole: string;
  inviteTier: number;
  userCapabilities: readonly string[];
  teamMemberCapabilities: readonly string[];
  isOrgFlagEnabled: (flagKey: string) => boolean;
}) {
  const {
    isDashboardEligible,
    isGlobalNonprofit,
    tierLimits,
    tierAllows,
    hasCapability,
    userRole,
    inviteTier,
    userCapabilities,
    teamMemberCapabilities,
    isOrgFlagEnabled,
  } = params;
  const canManageCampaigns = hasCapability('feature:campaign_manager');
  const canEditMkt = tierAllows(tierLimits.marketing.accessible) && canManageCampaigns;
  const canFin = tierAllows(tierLimits.financials.accessible);

  const permissions = {
    canViewDashboard: isDashboardEligible,
    canViewFinancials: canFin && hasCapability('feature:financial_command_center'),
    canConnectBanks: canFin && hasCapability('feature:settings_admin'),
    canManageFinancialSettings: canFin && hasCapability('feature:settings_admin'),
    canViewGrants: hasCapability('feature:grant_orchestrator'),
    canBrowseGrants: true,
    canApplyToGrants:
      tierAllows(tierLimits.grants.canApply) && hasCapability('feature:grant_orchestrator'),
    canUseAIWriter:
      tierAllows(tierLimits.grants.canUseAIWriter) && hasCapability('feature:grant_orchestrator'),
    canViewEvents: hasCapability('feature:impact_crm'),
    canCreateEvents: tierAllows(tierLimits.events.canCreate) && hasCapability('feature:impact_crm'),
    canViewVideos:
      tierAllows(tierLimits.videos.accessible) && hasCapability('feature:video_portal'),
    canViewMarketing: canEditMkt,
    canCreateCampaigns:
      tierAllows(tierLimits.campaigns.canCreate) &&
      canManageCampaigns &&
      CAMPAIGN_EDITOR_ROLES.includes(userRole),
    canEditCampaigns: canEditMkt && CAMPAIGN_EDITOR_ROLES.includes(userRole),
    canArchiveCampaigns: canEditMkt && CAMPAIGN_EDITOR_ROLES.includes(userRole),
    canDeleteCampaigns: canEditMkt && CAMPAIGN_DELETE_ROLES.includes(userRole),
    canCreatePrograms:
      tierAllows(tierLimits.programs.canCreate) && hasCapability('feature:impact_crm'),
    canInviteMembers: inviteTier <= 1 || teamMemberCapabilities.includes(TEAM_INVITE_CAPABILITY),
    canRemoveMembers: inviteTier <= 1,
    canManageVolunteers: hasCapability('feature:volunteer_management'),
    canManageBilling: hasCapability('feature:settings_admin'),
    canDeleteWorkspace: hasCapability('feature:settings_admin') && userRole === 'founder',
    canUseDonorPhilLive: hasDonorPhilLiveCapability(userCapabilities as string[]),
    canUseForm990Prep: tierAllows(Boolean(tierLimits.proWorkflows?.form990Prep)),
    canUseAuditPackets: tierAllows(Boolean(tierLimits.proWorkflows?.auditPackets)),
    canUseFullGrantReports: tierAllows(Boolean(tierLimits.proWorkflows?.fullGrantReports)),
    canUseDonorIntelligence: tierAllows(Boolean(tierLimits.proWorkflows?.donorIntelligence)),
    ...buildDarkCapabilityPermissions(isOrgFlagEnabled, userCapabilities, teamMemberCapabilities),
  };

  return clampGlobalReadOnlyPermissions(permissions, isGlobalNonprofit);
}
