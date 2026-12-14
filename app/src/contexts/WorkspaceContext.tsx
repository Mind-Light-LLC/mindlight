/**
 * @module WorkspaceContext
 *
 * Permissions, feature-flag, and multi-stakeholder scope engine for the Mind Light workspace.
 */
import React, { createContext, useContext, useEffect, useMemo } from 'react';
import api from '@api/client';
import { DONOR_PHIL_LIVE_CAPABILITY, hasDonorPhilLiveCapability } from '@api';
import { useInternalFlagPreview, useOrgFeatureFlags } from '@features/feature-flags';
import { PUBLIC_TEST_NONPROFIT_ID } from '@data/dev_test_nonprofit';
import { useCheckoutReturn, type Notifier } from '@hooks/useCheckoutReturn';
import { MULTI_STAKEHOLDER_ORCHESTRATION_FLAG, normalizeScopeId } from '@lib/stakeholderScope';
import { useAuth } from './AuthContext';
import {
  INERT_STAKEHOLDER_PRINCIPAL,
  StakeholderPrincipalProvider,
  useStakeholderPrincipal,
} from './StakeholderPrincipalContext';
import {
  TEST_ORG_DISCIPLINE_ITEMS,
  TestOrgDisciplinePreviewProvider,
  isTestNonprofitDisciplinePreviewAllowed,
  useTestOrgDisciplinePreview,
} from './TestOrgDisciplinePreviewContext';
import { useProfile } from './UserProfileContext';
import { WorkspaceTabClamp } from './WorkspaceTabClamp';
import { resolveMultiStakeholderBaseFlag } from './workspaceDarkCapabilities';
import { computeWorkspaceState } from './workspaceStateModel';

export * from './workspaceDarkCapabilities';
export {
  DONOR_PHIL_LIVE_CAPABILITY,
  MULTI_STAKEHOLDER_ORCHESTRATION_FLAG,
  TEST_ORG_DISCIPLINE_ITEMS,
  hasDonorPhilLiveCapability,
  isTestNonprofitDisciplinePreviewAllowed,
  useTestOrgDisciplinePreview,
};

const UNRESOLVED_WORKSPACE_ID = 'unclaimed-user-dashboard';
const UNCLAIMED_SENTINEL = UNRESOLVED_WORKSPACE_ID;

/**
 * Feature flag for the inline Phil Live Browser card in chat.
 * Live in production by default for all resolved non-demo organizations; fails
 * closed on explicit kill-switch override (`enabled = false`), demo mode,
 * org-flag read error, or unresolved/unclaimed workspace context.
 */
export const PHIL_INLINE_BROWSER_CAPABILITY = 'phil.inline_browser_chat_ui' as const;

/**
 * Plain Mode capability (`phil.plain_mode`): allows an organization or self-hosted
 * deployment (`VITE_PHIL_MODE=off`) to run every governed nonprofit workflow
 * deterministically with Phil AI turned off.
 */
export const PHIL_PLAIN_MODE_CAPABILITY = 'phil.plain_mode' as const;

export function isPhilPlainModeEnabled(params: {
  envMode?: string | null;
  orgFlags?: Record<string, boolean | undefined>;
  teamSettingsPlainMode?: boolean;
}): boolean {
  const mode = (params.envMode ?? '').trim().toLowerCase();
  if (mode === 'off' || mode === 'plain' || mode === 'none') return true;
  if (params.orgFlags?.[PHIL_PLAIN_MODE_CAPABILITY] === true) return true;
  return params.teamSettingsPlainMode === true;
}

export function isPhilInlineBrowserEnabled(params: {
  nonprofitId?: string | null;
  nonprofitSlug?: string | null;
  isDemoMode?: boolean;
  orgFlagsError?: boolean;
  killSwitchDisabled?: boolean;
  orgFlagEnabled?: boolean;
  userCapabilities?: readonly string[] | null;
  teamCapabilities?: readonly string[] | null;
}): boolean {
  if (params.isDemoMode || params.orgFlagsError || params.killSwitchDisabled) {
    return false;
  }
  const normalizedId = params.nonprofitId?.trim() ?? '';
  if (!normalizedId || normalizedId === UNRESOLVED_WORKSPACE_ID) {
    return false;
  }
  return true;
}

/**
 * Dark capability for the in-place V8 expanded stencils (D-2026-10-06a): a card opens over
 * the dimmed grid instead of a pop-up. On for the Mind Light test nonprofit and dev or test
 * previews first; dark for customers until `org_feature_flags` turns it on. An explicit
 * `false` override is a kill switch that wins over everything else.
 */
export const EXPANDED_STENCIL_V8_CAPABILITY = 'widgets.expanded_stencil_v8' as const;
/** The Mind Light test nonprofit's organization id. */
export const EXPANDED_STENCIL_V8_TEST_ORG_ID = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e' as const;
const EXPANDED_PREVIEW_ORGS = [
  EXPANDED_STENCIL_V8_TEST_ORG_ID,
  PUBLIC_TEST_NONPROFIT_ID,
  'preview',
  'preview-pack',
];
type OrgFlagMap = Record<string, boolean | undefined> | undefined;

export function isExpandedStencilV8Enabled(p: {
  nonprofitId?: string | null;
  nonprofitSlug?: string | null;
  isDevPreview?: boolean;
  orgFlags?: OrgFlagMap;
  orgFlagOverrides?: OrgFlagMap;
}): boolean {
  const override = p.orgFlagOverrides?.[EXPANDED_STENCIL_V8_CAPABILITY];
  if (override === false) return false;
  if (p.isDevPreview || override || p.orgFlags?.[EXPANDED_STENCIL_V8_CAPABILITY]) return true;
  const baseId = p.nonprofitId?.split(':')[0]?.trim() ?? '';
  return EXPANDED_PREVIEW_ORGS.includes(baseId) || p.nonprofitSlug === PUBLIC_TEST_NONPROFIT_ID;
}

export type WorkspaceNonprofitInput = {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  trial_ends_at?: string | null;
  plan_type?: string | null;
  subscription_status?: string | null;
  owner_id?: string | null;
  country?: string | null;
};

export type WorkspaceTeamMemberInput = {
  profile_id?: string | null;
  role?: string | null;
  status?: string | null;
  capabilities?: string[] | null;
  dashboard_allowed_tabs?: string[] | null;
};

export interface WorkspaceProviderProps {
  children: React.ReactNode;
  nonprofit?: WorkspaceNonprofitInput | null;
  team?: WorkspaceTeamMemberInput[];
  volunteerConfig?: { allowed_tabs?: string[] } | null;
  refreshWorkspace?: ((opts?: { background?: boolean }) => unknown) | null;
  activeDashboardTab?: string;
  setActiveDashboardTab?: (tab: string) => void;
  notify?: Notifier | null;
}

const WorkspaceContext = createContext<Record<string, unknown>>({});

export const useWorkspace = () => useContext(WorkspaceContext);

interface WorkspaceResolvedEnv {
  activeNonprofitId: string;
  realNonprofitId: string | null;
  orgFeatureFlags: ReturnType<typeof useOrgFeatureFlags>;
  internalPreview: ReturnType<typeof useInternalFlagPreview>;
  flagEnabledWithoutPrincipal: boolean;
}

function WorkspaceProviderContent({
  children,
  nonprofit,
  team = [],
  volunteerConfig = null,
  refreshWorkspace = null,
  activeDashboardTab,
  setActiveDashboardTab,
  notify = null,
  env,
}: WorkspaceProviderProps & { env: WorkspaceResolvedEnv }) {
  const { user } = useAuth();
  const { profile } = useProfile();
  const stakeholder = useStakeholderPrincipal();

  const planCheckout = useCheckoutReturn(
    nonprofit?.id ? String(nonprofit.id) : null,
    () => refreshWorkspace?.({ background: true }),
    notify,
  );

  useEffect(() => {
    const rawNid = nonprofit?.id != null && nonprofit.id !== '' ? String(nonprofit.id) : null;
    const contextNid =
      rawNid && rawNid !== UNCLAIMED_SENTINEL ? rawNid : (stakeholder.targetNonprofitId ?? rawNid);
    api.setNonprofitContext(contextNid);
  }, [nonprofit?.id, stakeholder.targetNonprofitId]);

  const workspaceState = useMemo(
    () =>
      computeWorkspaceState({
        user,
        profile,
        nonprofit,
        team,
        volunteerConfig,
        refreshWorkspace,
        setActiveDashboardTab,
        activeNonprofitId: env.activeNonprofitId,
        realNonprofitId: env.realNonprofitId,
        orgFeatureFlags: env.orgFeatureFlags,
        internalPreview: env.internalPreview,
        flagEnabledWithoutPrincipal: env.flagEnabledWithoutPrincipal,
        stakeholder,
        isProd: Boolean(import.meta.env.PROD),
      }),
    [
      env.activeNonprofitId,
      env.flagEnabledWithoutPrincipal,
      env.internalPreview,
      env.orgFeatureFlags,
      env.realNonprofitId,
      nonprofit,
      profile,
      refreshWorkspace,
      setActiveDashboardTab,
      stakeholder,
      team,
      user,
      volunteerConfig,
    ],
  );

  // Only the inputs `isPhilInlineBrowserEnabled` reads; it is live for every resolved org.
  const philInlineBrowserEnabled = useMemo(
    () =>
      isPhilInlineBrowserEnabled({
        nonprofitId: env.realNonprofitId ?? env.activeNonprofitId,
        isDemoMode: Boolean(workspaceState.isDemoMode),
        orgFlagsError: Boolean(env.orgFeatureFlags.error),
        killSwitchDisabled:
          (env.orgFeatureFlags.overrides as OrgFlagMap)?.[PHIL_INLINE_BROWSER_CAPABILITY] === false,
      }),
    [
      env.activeNonprofitId,
      env.orgFeatureFlags.error,
      env.orgFeatureFlags.overrides,
      env.realNonprofitId,
      workspaceState.isDemoMode,
    ],
  );

  const expandedStencilV8Enabled = useMemo(
    () =>
      isExpandedStencilV8Enabled({
        nonprofitId: env.realNonprofitId,
        nonprofitSlug: nonprofit?.slug,
        isDevPreview: Boolean(import.meta.env.DEV),
        orgFlags: env.orgFeatureFlags.flags as OrgFlagMap,
        orgFlagOverrides: env.orgFeatureFlags.overrides as OrgFlagMap,
      }),
    [env.orgFeatureFlags, env.realNonprofitId, nonprofit?.slug],
  );

  const contextValue = useMemo(
    () =>
      ({
        ...workspaceState,
        planCheckout,
        philInlineBrowserEnabled,
        expandedStencilV8Enabled,
      }) as Record<string, unknown>,
    [workspaceState, planCheckout, philInlineBrowserEnabled, expandedStencilV8Enabled],
  );

  return (
    <WorkspaceContext.Provider value={contextValue}>
      <WorkspaceTabClamp
        allowedTabs={workspaceState.allowedTabs}
        activeTab={activeDashboardTab}
        setActiveTab={setActiveDashboardTab}
      />
      {children}
    </WorkspaceContext.Provider>
  );
}

export const WorkspaceProvider = (props: WorkspaceProviderProps) => {
  const { user } = useAuth();
  const { profile } = useProfile();
  const outerStakeholder = useStakeholderPrincipal();

  const profileNonprofitId = typeof profile?.nonprofit_id === 'string' ? profile.nonprofit_id : '';
  const activeNonprofitId =
    (props.nonprofit?.id != null && props.nonprofit.id !== ''
      ? String(props.nonprofit.id)
      : null) ||
    profileNonprofitId ||
    '';
  const realNonprofitId =
    activeNonprofitId && activeNonprofitId !== UNCLAIMED_SENTINEL
      ? normalizeScopeId(activeNonprofitId)
      : null;

  const orgFeatureFlags = useOrgFeatureFlags(user ? activeNonprofitId : null);
  const internalPreview = useInternalFlagPreview(user?.email);
  const userCaps: string[] = Array.isArray(profile?.capabilities)
    ? (profile?.capabilities as string[])
    : [];
  const activeSeat = user
    ? (props.team ?? []).find((m) => m.profile_id === user.id && m.status === 'active')
    : undefined;
  const teamCaps: string[] = Array.isArray(activeSeat?.capabilities)
    ? (activeSeat?.capabilities as string[])
    : [];

  const flagEnabledWithoutPrincipal = resolveMultiStakeholderBaseFlag({
    isSignedIn: Boolean(user),
    realNonprofitId,
    orgFlags: orgFeatureFlags.flags,
    orgFlagOverrides: orgFeatureFlags.overrides,
    orgFlagsError: orgFeatureFlags.error,
    userCapabilities: userCaps,
    teamCapabilities: teamCaps,
    userEmail: user?.email,
    internalPreviewOverrides: internalPreview.internalPreviewOverrides,
  });

  const env: WorkspaceResolvedEnv = {
    activeNonprofitId,
    realNonprofitId,
    orgFeatureFlags,
    internalPreview,
    flagEnabledWithoutPrincipal,
  };

  const testOrgPreviewAllowed = isTestNonprofitDisciplinePreviewAllowed({
    nonprofitId: realNonprofitId,
    nonprofitSlug: props.nonprofit?.slug,
    killSwitchDisabled:
      orgFeatureFlags.overrides?.[MULTI_STAKEHOLDER_ORCHESTRATION_FLAG as never] === false,
  });

  const innerContent = (
    <TestOrgDisciplinePreviewProvider
      enabled={testOrgPreviewAllowed}
      realNonprofitId={realNonprofitId}
      nonprofitName={props.nonprofit?.name ?? null}
      userId={user?.id ?? null}
      onResetTab={props.setActiveDashboardTab}
    >
      <WorkspaceProviderContent {...props} env={env} />
    </TestOrgDisciplinePreviewProvider>
  );

  if (
    outerStakeholder === INERT_STAKEHOLDER_PRINCIPAL &&
    flagEnabledWithoutPrincipal &&
    Boolean(user?.id)
  ) {
    return (
      <StakeholderPrincipalProvider enabled userId={user?.id ?? null}>
        {innerContent}
      </StakeholderPrincipalProvider>
    );
  }
  return innerContent;
};
