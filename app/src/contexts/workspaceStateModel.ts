import { isTestNonprofit } from '@data/dev_test_nonprofit';
import {
  resolveEffectiveOrgFlag,
  type useInternalFlagPreview,
  type useOrgFeatureFlags,
} from '@features/feature-flags';
import { isDashboardEligibleIdentityType } from '@lib/dashboardAccess';
import { isDashboardLeadershipRole } from '@lib/nonprofitTeamRoles';
import {
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  isDashboardEligibleStakeholder,
  resolveWorkspaceScope,
} from '@lib/stakeholderScope';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { getTierLimits, meetsTierRequirement } from '@lib/tierLimits';
import {
  mergeImplicitDashboardTabs,
  normalizeStaffDashboardAllowlist,
} from '@lib/workspaceDashboardAllowlist';
import type { StakeholderPrincipalContextValue } from './StakeholderPrincipalContext';
import type { WorkspaceNonprofitInput, WorkspaceTeamMemberInput } from './WorkspaceContext';
import {
  ORG_RECORD_MODEL_V2_CAPABILITY,
  buildWorkspacePermissions,
  evaluateWorkspaceOrgFlag,
  resolveWorkspacePlanTier,
} from './workspaceDarkCapabilities';

export interface ComputeWorkspaceStateInput {
  user: { id?: string; email?: string } | null | undefined;
  profile: Record<string, unknown> | null | undefined;
  nonprofit?: WorkspaceNonprofitInput | null;
  team: WorkspaceTeamMemberInput[];
  volunteerConfig?: { allowed_tabs?: string[] } | null;
  refreshWorkspace?: ((opts?: { background?: boolean }) => unknown) | null;
  setActiveDashboardTab?: (tab: string) => void;
  activeNonprofitId: string;
  realNonprofitId: string | null;
  orgFeatureFlags: ReturnType<typeof useOrgFeatureFlags>;
  internalPreview: ReturnType<typeof useInternalFlagPreview>;
  flagEnabledWithoutPrincipal: boolean;
  stakeholder: StakeholderPrincipalContextValue;
  isProd: boolean;
}

export function computeWorkspaceState(input: ComputeWorkspaceStateInput) {
  const {
    user,
    profile,
    nonprofit,
    team,
    volunteerConfig,
    refreshWorkspace = null,
    setActiveDashboardTab,
    activeNonprofitId,
    realNonprofitId,
    orgFeatureFlags,
    internalPreview,
    flagEnabledWithoutPrincipal,
    stakeholder,
    isProd,
  } = input;
  const {
    isInternalMindlightUser,
    internalPreviewOverrides,
    setInternalFlagPreview,
    clearInternalFlagPreviews,
  } = internalPreview;

  const teamRows = team ?? [];
  const safeNonprofitId = nonprofit?.id ? String(nonprofit.id) : '';
  const isGlobalNonprofit = String(nonprofit?.country ?? 'US').toUpperCase() !== 'US';
  const identityType =
    typeof profile?.user_type === 'string' && profile.user_type ? profile.user_type : 'donor';
  const dashboardNonprofitId = activeNonprofitId;
  const isDemoMode = !user;
  const isPlatformAdmin = identityType === 'platform_admin';
  const hasActivePrincipal = Boolean(stakeholder.activeMembership);
  const multiStakeholderEnabled =
    !isDemoMode && (flagEnabledWithoutPrincipal || hasActivePrincipal);

  const resolvedScope = resolveWorkspaceScope({
    nonprofitId: realNonprofitId,
    activePrincipalId: stakeholder.activePrincipal?.id ?? null,
    targetNonprofitId: stakeholder.targetNonprofitId,
  });

  const stakeholderEligible =
    !isDemoMode &&
    isDashboardEligibleStakeholder({
      identityType: stakeholder.principalKind ?? identityType,
      hasActivePrincipalMembership: hasActivePrincipal,
      multiStakeholderFlagEnabled: multiStakeholderEnabled,
    });

  const isDashboardEligible =
    isDemoMode ||
    (isDashboardEligibleIdentityType(identityType) &&
      (!!dashboardNonprofitId || isPlatformAdmin)) ||
    stakeholderEligible;
  const isDonorOnly = !isDemoMode && identityType === 'donor' && !hasActivePrincipal;

  const {
    planTier,
    isTrialActive,
    isTrialExpired,
    trialDaysRemaining,
    isSubscriptionPastDue,
    isSubscriptionUnpaid,
  } = resolveWorkspacePlanTier({
    isDemoMode,
    planType: nonprofit?.plan_type,
    subscriptionStatus: nonprofit?.subscription_status,
    trialEndsAt: nonprofit?.trial_ends_at,
    userEmail: user?.email,
    isProd,
  });

  const tierLimits = getTierLimits(planTier);
  const isPro = meetsTierRequirement(planTier, 'pro');
  const isFree = planTier === 'free';
  const isVerified = meetsTierRequirement(planTier, 'verified');

  let userRole = 'none';
  if (user) {
    const teamMember = teamRows.find((m) => m.profile_id === user.id);
    if (identityType === 'platform_admin') {
      userRole = 'founder';
    } else if (teamMember && isDashboardLeadershipRole(teamMember.role)) {
      userRole = teamMember.role || 'founder';
    } else if (nonprofit && nonprofit.owner_id === user.id) {
      userRole = 'founder';
    } else if (teamMember) {
      userRole = teamMember.role || 'none';
    }
  }

  const isAdminOrFounder = isDashboardLeadershipRole(userRole);
  const isTeamMember = userRole !== 'none';
  const isVolunteer = !!volunteerConfig && !isTeamMember;
  const isDonor =
    isDonorOnly || (!isTeamMember && !isVolunteer && !isDemoMode && !stakeholderEligible);
  const isSandboxNonprofit = isTestNonprofit(safeNonprofitId);
  const showPremiumModuleExplainer =
    !user || (isSandboxNonprofit && !isTeamMember && !isVolunteer && !isPlatformAdmin);

  const userCapabilities: string[] = Array.isArray(profile?.capabilities)
    ? (profile?.capabilities as string[])
    : [];
  const isTestUser =
    !isProd && Boolean(user?.email?.includes('test') || user?.email?.includes('example'));
  const canBypassFeatureFlags = isDemoMode || isTestUser || isPlatformAdmin || isAdminOrFounder;
  const canBypassTierLimits = isDemoMode || isTestUser || isPlatformAdmin;
  const hasCapability = (cap: string | null | undefined) =>
    !cap || canBypassFeatureFlags || userCapabilities.includes(cap);
  const tierAllows = (allowed: boolean) => canBypassTierLimits || allowed;

  const activeTeamRow = user
    ? teamRows.find((m) => m.profile_id === user.id && m.status === 'active')
    : undefined;
  const teamMemberCapabilities: string[] = Array.isArray(activeTeamRow?.capabilities)
    ? (activeTeamRow?.capabilities as string[])
    : [];
  const inviteTier = isPlatformAdmin
    ? 0
    : activeTeamRow
      ? getTeamRoleTier(activeTeamRow.role)
      : user && nonprofit?.owner_id === user.id
        ? 0
        : Number.POSITIVE_INFINITY;

  const isOrgFlagEnabled = (flagKey: string): boolean => {
    if (flagKey === MULTI_STAKEHOLDER_ORCHESTRATION_FLAG) return multiStakeholderEnabled;
    const orgEnabled = evaluateWorkspaceOrgFlag(flagKey, {
      isDemoMode,
      activeNonprofitId: dashboardNonprofitId,
      orgFlags: orgFeatureFlags.flags,
      orgFlagOverrides: orgFeatureFlags.overrides,
      orgFlagsError: orgFeatureFlags.error,
      userCapabilities,
      teamCapabilities: teamMemberCapabilities,
    });
    return resolveEffectiveOrgFlag({
      flagKey,
      orgEnabled,
      userEmail: user?.email,
      overrides: internalPreviewOverrides,
    });
  };

  let allowedTabs: string[] | null = null;
  const isNonNonprofitStakeholder = Boolean(
    stakeholder.principalKind && stakeholder.principalKind !== 'nonprofit',
  );
  if (!isNonNonprofitStakeholder) {
    if (isVolunteer) {
      const raw = volunteerConfig?.allowed_tabs || [];
      allowedTabs = mergeImplicitDashboardTabs(raw.length > 0 ? raw : ['phil']);
    } else if (user && !isDemoMode && !isPlatformAdmin && !isDashboardLeadershipRole(userRole)) {
      const memberRow = teamRows.find((m) => m.profile_id === user.id);
      if (memberRow && Array.isArray(memberRow.dashboard_allowed_tabs)) {
        allowedTabs = normalizeStaffDashboardAllowlist(memberRow.dashboard_allowed_tabs);
      }
    }
  }

  const effectivePermissions = buildWorkspacePermissions({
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
  });

  return {
    nonprofitId: safeNonprofitId,
    dashboardNonprofitId,
    identityType,
    userRole,
    planTier,
    isTrialActive,
    isTrialExpired,
    trialDaysRemaining,
    isSubscriptionPastDue,
    isSubscriptionUnpaid,
    effectiveTier: planTier,
    tierLimits,
    meetsTierRequirement: (required: string) => meetsTierRequirement(planTier, required),
    isDemoMode,
    isSandboxNonprofit,
    showPremiumModuleExplainer,
    isPro,
    isFree,
    isVerified,
    isPlatformAdmin,
    isDashboardEligible,
    isDonorOnly,
    isAdminOrFounder,
    isVolunteer,
    isDonor,
    userCapabilities,
    teamMemberCapabilities,
    canBypassTierLimits,
    orgRecordModelV2Enabled: isOrgFlagEnabled(ORG_RECORD_MODEL_V2_CAPABILITY),
    orgFeatureFlags,
    isOrgFlagEnabled,
    isInternalMindlightUser,
    internalPreviewOverrides,
    setInternalFlagPreview,
    clearInternalFlagPreviews,
    allowedTabs,
    permissions: effectivePermissions,
    isGlobalNonprofit,
    isWorkspaceReadOnly: isGlobalNonprofit,
    refreshWorkspace,
    setDashboardTab: setActiveDashboardTab,
    activePrincipal: stakeholder.activePrincipal,
    principalKind: stakeholder.principalKind,
    activeMembership: stakeholder.activeMembership,
    principalMemberships: stakeholder.memberships,
    activeGrants: stakeholder.activeGrants,
    grantedScopes: stakeholder.grantedScopes,
    workspaceScopeId: resolvedScope.workspaceScopeId,
    workspaceScopeKind: resolvedScope.scopeKind,
    targetNonprofitId: stakeholder.targetNonprofitId,
    effectiveNonprofitId: resolvedScope.effectiveNonprofitId,
    canMountSceneOverlays: resolvedScope.canMountSceneOverlays,
    multiStakeholderEnabled,
    switchPrincipal: stakeholder.switchPrincipal,
    selectTargetNonprofit: stakeholder.selectTargetNonprofit,
    refreshPrincipalMemberships: stakeholder.refreshMemberships,
    ...effectivePermissions,
  };
}
