import React from 'react';
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { INTERNAL_PREVIEW_STORAGE_KEY } from '@features/feature-flags';
import {
  DONOR_PHIL_LIVE_CAPABILITY,
  ORG_RECORD_MODEL_V2_CAPABILITY,
  PHIL_ACTORS_RUNTIME_CAPABILITY,
  PHIL_DREAMING_CURRENTS_CAPABILITY,
  PHIL_LIQUID_GLASS_BAR_CAPABILITY,
  PHIL_MONITORS_V1_CAPABILITY,
  PHIL_PAGE_CAPABILITY,
  PHIL_SEND_TO_USER_GATE_CAPABILITY,
  PHIL_SIDE_PORTAL_CAPABILITY,
  PHIL_SIDE_PORTAL_OPT_OUT,
  hasDonorPhilLiveCapability,
  hasOrgRecordModelV2Capability,
  hasPhilActorsRuntimeCapability,
  hasPhilDreamingCurrentsCapability,
  hasPhilLiquidGlassBarCapability,
  hasPhilMonitorsV1Capability,
  hasPhilSendToUserGateCapability,
  hasPhilSidePortalCapability,
  WorkspaceProvider,
  useWorkspace,
} from './WorkspaceContext';

const authMock = vi.hoisted(() => ({
  user: { id: 'user_owner_1', email: 'founder@rivertown.org' } as {
    id: string;
    email?: string;
  } | null,
}));
const profileMock = vi.hoisted(() => ({
  profile: {
    id: 'user_owner_1',
    user_type: 'nonprofit_admin',
    nonprofit_id: 'np_1',
    capabilities: [] as string[],
  } as Record<string, unknown> | null,
}));

vi.mock('./AuthContext', () => ({
  useAuth: () => ({ user: authMock.user }),
}));
vi.mock('./UserProfileContext', () => ({
  useProfile: () => ({ profile: profileMock.profile }),
}));
const toastMock = vi.hoisted(() => ({ success: vi.fn(), info: vi.fn(), error: vi.fn() }));
const confirmMock = vi.hoisted(() => vi.fn());
const listOrgFlagsMock = vi.hoisted(() => vi.fn());
vi.mock('@api/domains/financialsCheckout', () => ({
  financialsCheckoutApi: { confirmSubscriptionCheckout: confirmMock },
}));
vi.mock('@api/domains/orgFeatureFlags', () => ({
  listOrgFeatureFlags: listOrgFlagsMock,
}));

function PlanCheckoutProbe() {
  const ws = useWorkspace() as { planCheckout?: { state: string; planName?: string } };
  return (
    <span data-testid="ws-plan-checkout">
      {ws.planCheckout?.state}
      {ws.planCheckout?.planName ? `:${ws.planCheckout.planName}` : ''}
    </span>
  );
}

function Probe() {
  const ws = useWorkspace() as {
    userRole?: string;
    isAdminOrFounder?: boolean;
    canCreatePrograms?: boolean;
    canViewFinancials?: boolean;
    orgRecordModelV2Enabled?: boolean;
  };
  return (
    <div>
      <span data-testid="ws-role">{ws.userRole}</span>
      <span data-testid="ws-leader">{String(Boolean(ws.isAdminOrFounder))}</span>
      <span data-testid="ws-programs">{String(Boolean(ws.canCreatePrograms))}</span>
      <span data-testid="ws-financials">{String(Boolean(ws.canViewFinancials))}</span>
      <span data-testid="ws-org-record-v2">{String(Boolean(ws.orgRecordModelV2Enabled))}</span>
    </div>
  );
}

describe('WorkspaceContext', () => {
  afterEach(() => {
    cleanup();
    window.localStorage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
    authMock.user = { id: 'user_owner_1', email: 'founder@rivertown.org' };
    profileMock.profile = {
      id: 'user_owner_1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [],
    };
  });
  it('promotes the workspace owner to founder and unlocks workspace capabilities even when team row is provisional staff', () => {
    render(
      <WorkspaceProvider
        nonprofit={{
          id: 'np_1',
          owner_id: 'user_owner_1',
          plan_type: 'free',
          trial_ends_at: new Date(Date.now() + 7 * 86400000).toISOString(),
          country: 'US',
        }}
        team={[{ profile_id: 'user_owner_1', role: 'staff', status: 'active' }]}
      >
        <Probe />
      </WorkspaceProvider>,
    );

    expect(screen.getByTestId('ws-role').textContent).toBe('founder');
    expect(screen.getByTestId('ws-leader').textContent).toBe('true');
    expect(screen.getByTestId('ws-programs').textContent).toBe('true');
    expect(screen.getByTestId('ws-financials').textContent).toBe('true');
  });

  it('publishes a confirmed Stripe return as planCheckout and refreshes the org quietly', async () => {
    window.history.replaceState(
      null,
      '',
      '/dashboard?upgraded=true&session_id=cs_test_a1B2c3D4e5F6g7H8',
    );
    confirmMock.mockResolvedValue({ data: { confirmed: true, planTier: 'pro' }, error: null });
    const refreshWorkspace = vi.fn();

    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'free', country: 'US' }}
        refreshWorkspace={refreshWorkspace}
        notify={toastMock}
      >
        <PlanCheckoutProbe />
      </WorkspaceProvider>,
    );

    expect(screen.getByTestId('ws-plan-checkout').textContent).toBe('confirming');
    expect(await screen.findByText('confirmed:Mind Light Pro')).toBeTruthy();
    expect(confirmMock).toHaveBeenCalledWith({
      nonprofitId: 'np_1',
      sessionId: 'cs_test_a1B2c3D4e5F6g7H8',
    });
    expect(refreshWorkspace).toHaveBeenCalledWith({ background: true });
    expect(toastMock.success).toHaveBeenCalledWith(
      'Upgrade confirmed. You are now on Mind Light Pro.',
    );
    expect(window.location.search).toBe('');
  });

  it('stays idle on an ordinary visit', () => {
    confirmMock.mockClear();
    window.history.replaceState(null, '', '/dashboard');
    render(
      <WorkspaceProvider nonprofit={{ id: 'np_1', plan_type: 'free', country: 'US' }}>
        <PlanCheckoutProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-plan-checkout').textContent).toBe('idle');
    expect(confirmMock).not.toHaveBeenCalled();
  });

  it('keeps feature:donor_phil_live dark by default and unlocks only when explicitly present', () => {
    expect(DONOR_PHIL_LIVE_CAPABILITY).toBe('feature:donor_phil_live');
    expect(hasDonorPhilLiveCapability(null)).toBe(false);
    expect(hasDonorPhilLiveCapability([])).toBe(false);
    expect(hasDonorPhilLiveCapability(['feature:impact_crm'])).toBe(false);
    expect(hasDonorPhilLiveCapability([DONOR_PHIL_LIVE_CAPABILITY])).toBe(true);
  });

  it('keeps phil.liquid_glass_simple_bar dark by default and unlocks via profile or team capabilities', () => {
    expect(PHIL_LIQUID_GLASS_BAR_CAPABILITY).toBe('phil.liquid_glass_simple_bar');
    expect(hasPhilLiquidGlassBarCapability(null, null)).toBe(false);
    expect(hasPhilLiquidGlassBarCapability([], [])).toBe(false);
    expect(hasPhilLiquidGlassBarCapability(['feature:impact_crm'], [])).toBe(false);
    expect(hasPhilLiquidGlassBarCapability([PHIL_LIQUID_GLASS_BAR_CAPABILITY], [])).toBe(true);
    expect(hasPhilLiquidGlassBarCapability([], [PHIL_LIQUID_GLASS_BAR_CAPABILITY])).toBe(true);
  });

  it('keeps Phil platform dark capabilities off by default and in demo mode, unlocking only via profile or active team seat', () => {
    expect(PHIL_ACTORS_RUNTIME_CAPABILITY).toBe('phil.actors_runtime');
    expect(PHIL_SEND_TO_USER_GATE_CAPABILITY).toBe('phil.send_to_user_gate');
    expect(PHIL_MONITORS_V1_CAPABILITY).toBe('phil.monitors_v1');
    expect(PHIL_DREAMING_CURRENTS_CAPABILITY).toBe('phil.dreaming_currents');

    expect(hasPhilActorsRuntimeCapability(null, [])).toBe(false);
    expect(hasPhilSendToUserGateCapability([], null)).toBe(false);
    expect(hasPhilMonitorsV1Capability([], [])).toBe(false);
    expect(hasPhilDreamingCurrentsCapability([], [])).toBe(false);

    expect(hasPhilActorsRuntimeCapability([PHIL_ACTORS_RUNTIME_CAPABILITY], [])).toBe(true);
    expect(hasPhilSendToUserGateCapability([], [PHIL_SEND_TO_USER_GATE_CAPABILITY])).toBe(true);
    expect(hasPhilMonitorsV1Capability([PHIL_MONITORS_V1_CAPABILITY], [])).toBe(true);
    expect(hasPhilDreamingCurrentsCapability([], [PHIL_DREAMING_CURRENTS_CAPABILITY])).toBe(true);

    function PhilFlagsProbe() {
      const ws = useWorkspace() as {
        philActorsRuntimeEnabled?: boolean;
        philSendToUserGateEnabled?: boolean;
        philMonitorsV1Enabled?: boolean;
        philDreamingCurrentsEnabled?: boolean;
      };
      return (
        <span data-testid="phil-flags">
          {[
            Boolean(ws.philActorsRuntimeEnabled),
            Boolean(ws.philSendToUserGateEnabled),
            Boolean(ws.philMonitorsV1Enabled),
            Boolean(ws.philDreamingCurrentsEnabled),
          ].join(',')}
        </span>
      );
    }

    // Demo mode keeps all four dark even when profile mock carries them
    authMock.user = null;
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY, PHIL_MONITORS_V1_CAPABILITY],
    };
    render(
      <WorkspaceProvider nonprofit={{ id: 'np_1', plan_type: 'verified', country: 'US' }}>
        <PhilFlagsProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('phil-flags').textContent).toBe('false,false,false,false');
    cleanup();

    // Authenticated member gets promoted ring_2 defaults on resolved orgs and honors kill switches
    authMock.user = { id: 'u1', email: 'founder@rivertown.org' };
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [],
    };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'u1', plan_type: 'verified', country: 'US' }}
        team={[{ profile_id: 'u1', role: 'admin', status: 'active', capabilities: [] }]}
      >
        <PhilFlagsProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('phil-flags').textContent).toBe('true,true,true,true');
  });

  it('enables org.record_model_v2 at ring_2 for resolved live orgs while staying off in demo or unclaimed orgs', () => {
    expect(ORG_RECORD_MODEL_V2_CAPABILITY).toBe('org.record_model_v2');
    expect(hasOrgRecordModelV2Capability(null, [])).toBe(false);
    expect(hasOrgRecordModelV2Capability([ORG_RECORD_MODEL_V2_CAPABILITY], [])).toBe(true);
    expect(hasOrgRecordModelV2Capability([], [ORG_RECORD_MODEL_V2_CAPABILITY])).toBe(true);

    const cases: Array<
      [
        string,
        Record<string, unknown> | null,
        string,
        string | null,
        string[],
        { status: string; capabilities?: string[] }[],
        string,
      ]
    > = [
      [
        'default live',
        { id: 'u1', email: 'a@b.org' },
        'np_1',
        'np_1',
        [],
        [{ status: 'active' }],
        'true',
      ],
      ['demo', null, 'np_1', 'np_1', [ORG_RECORD_MODEL_V2_CAPABILITY], [], 'false'],
      [
        'unclaimed',
        { id: 'u1', email: 'a@b.org' },
        'unclaimed-user-dashboard',
        null,
        [ORG_RECORD_MODEL_V2_CAPABILITY],
        [],
        'false',
      ],
    ];
    for (const [, user, npId, profileNpId, caps, team, expected] of cases) {
      authMock.user = user;
      profileMock.profile = {
        id: 'u1',
        user_type: 'nonprofit_admin',
        nonprofit_id: profileNpId,
        capabilities: caps,
      };
      render(
        <WorkspaceProvider
          nonprofit={{ id: npId, owner_id: 'u1', plan_type: 'verified', country: 'US' }}
          team={team.map((t) => ({ profile_id: 'u1', role: 'admin', ...t }))}
        >
          <Probe />
        </WorkspaceProvider>,
      );
      expect(screen.getByTestId('ws-org-record-v2').textContent).toBe(expected);
      cleanup();
    }
  });

  it('ignores email-based planTier overrides and test/example bypasses when import.meta.env.PROD is true', () => {
    function TierBypassProbe() {
      const ws = useWorkspace() as {
        planTier?: string;
        isVerified?: boolean;
        isPro?: boolean;
        canBypassTierLimits?: boolean;
        canViewFinancials?: boolean;
      };
      return (
        <div>
          <span data-testid="prod-tier">{ws.planTier}</span>
          <span data-testid="prod-verified">{String(Boolean(ws.isVerified))}</span>
          <span data-testid="prod-pro">{String(Boolean(ws.isPro))}</span>
          <span data-testid="prod-bypass">{String(Boolean(ws.canBypassTierLimits))}</span>
          <span data-testid="prod-fin">{String(Boolean(ws.canViewFinancials))}</span>
        </div>
      );
    }

    vi.stubEnv('PROD', true);
    try {
      authMock.user = { id: 'staff_1', email: 'attacker+verified-test@example.com' };
      profileMock.profile = {
        id: 'staff_1',
        user_type: 'nonprofit_admin',
        nonprofit_id: 'np_free',
        capabilities: [],
      };

      render(
        <WorkspaceProvider
          nonprofit={{ id: 'np_free', owner_id: 'other_owner', plan_type: 'free', country: 'US' }}
          team={[{ profile_id: 'staff_1', role: 'staff', status: 'active' }]}
        >
          <TierBypassProbe />
        </WorkspaceProvider>,
      );

      expect(screen.getByTestId('prod-tier').textContent).toBe('free');
      expect(screen.getByTestId('prod-verified').textContent).toBe('false');
      expect(screen.getByTestId('prod-pro').textContent).toBe('false');
      expect(screen.getByTestId('prod-bypass').textContent).toBe('false');
      expect(screen.getByTestId('prod-fin').textContent).toBe('false');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('enables phil.side_portal by default in live and demo workspaces, allowing opt-out via !phil.side_portal', () => {
    expect(PHIL_SIDE_PORTAL_CAPABILITY).toBe('phil.side_portal');
    expect(PHIL_SIDE_PORTAL_OPT_OUT).toBe('!phil.side_portal');
    expect(hasPhilSidePortalCapability(null, null)).toBe(true);
    expect(hasPhilSidePortalCapability([], [])).toBe(true);
    expect(hasPhilSidePortalCapability([PHIL_SIDE_PORTAL_CAPABILITY], [])).toBe(true);
    expect(hasPhilSidePortalCapability([PHIL_SIDE_PORTAL_OPT_OUT], [])).toBe(false);
    expect(hasPhilSidePortalCapability([], [PHIL_SIDE_PORTAL_OPT_OUT])).toBe(false);

    function SidePortalProbe() {
      const ws = useWorkspace() as { philSidePortalEnabled?: boolean };
      return <span data-testid="ws-side-portal">{String(Boolean(ws.philSidePortalEnabled))}</span>;
    }

    // Demo mode enables Side Portal by default
    authMock.user = null;
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [],
    };
    render(
      <WorkspaceProvider nonprofit={{ id: 'np_1', plan_type: 'verified', country: 'US' }}>
        <SidePortalProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-side-portal').textContent).toBe('true');
    cleanup();

    // Live workspace enables Side Portal by default without explicit capability rows
    authMock.user = { id: 'u1', email: 'founder@rivertown.org' };
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [],
    };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'u1', plan_type: 'verified', country: 'US' }}
        team={[{ profile_id: 'u1', role: 'admin', status: 'active', capabilities: [] }]}
      >
        <SidePortalProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-side-portal').textContent).toBe('true');
    cleanup();

    // Profile opt-out disables Side Portal
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [PHIL_SIDE_PORTAL_OPT_OUT],
    };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'u1', plan_type: 'verified', country: 'US' }}
        team={[{ profile_id: 'u1', role: 'admin', status: 'active', capabilities: [] }]}
      >
        <SidePortalProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-side-portal').textContent).toBe('false');
    cleanup();

    // Active team seat opt-out disables Side Portal, whereas invited seat does not
    profileMock.profile = {
      id: 'u1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [],
    };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'u1', plan_type: 'verified', country: 'US' }}
        team={[
          {
            profile_id: 'u1',
            role: 'admin',
            status: 'invited',
            capabilities: [PHIL_SIDE_PORTAL_OPT_OUT],
          },
        ]}
      >
        <SidePortalProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-side-portal').textContent).toBe('true');
    cleanup();

    render(
      <WorkspaceProvider
        nonprofit={{
          id: 'np_1',
          owner_id: 'u1',
          plan_type: 'verified',
          country: 'US',
        }}
        team={[
          {
            profile_id: 'u1',
            role: 'admin',
            status: 'active',
            capabilities: [PHIL_SIDE_PORTAL_OPT_OUT],
          },
        ]}
      >
        <SidePortalProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('ws-side-portal').textContent).toBe('false');
  });

  it('mounts synchronously without blocking on org_feature_flags and applies resolved DB overrides', async () => {
    let resolveFlags:
      | ((value: {
          data: Array<{ flag_key: string; enabled: boolean }>;
          error: Error | null;
        }) => void)
      | null = null;
    listOrgFlagsMock.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveFlags = resolve;
        }),
    );

    function OrgFlagProbe() {
      const ws = useWorkspace() as {
        philActorsRuntimeEnabled?: boolean;
        orgRecordModelV2Enabled?: boolean;
        philManagePage?: boolean;
        philLiquidGlassSimpleBar?: boolean;
        isOrgFlagEnabled?: (flagKey: string) => boolean;
      };
      return (
        <span data-testid="org-dark-flags">
          {[
            Boolean(ws.philActorsRuntimeEnabled),
            Boolean(ws.orgRecordModelV2Enabled),
            Boolean(ws.philManagePage),
            Boolean(ws.philLiquidGlassSimpleBar),
            Boolean(ws.isOrgFlagEnabled?.('rail.four_rooms')),
            Boolean(ws.isOrgFlagEnabled?.('tasks.task_bank')),
          ].join(',')}
        </span>
      );
    }

    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <WorkspaceProvider
          nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'pro', country: 'US' }}
          team={[{ profile_id: 'user_owner_1', role: 'founder', status: 'active' }]}
        >
          <OrgFlagProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );

    // Mounts synchronously using defaults (ring_2 flags true, ring_0 rail.four_rooms false)
    expect(screen.getByTestId('org-dark-flags').textContent).toBe('true,true,true,true,false,true');
    expect(listOrgFlagsMock).toHaveBeenCalledWith('np_1');

    resolveFlags?.({
      data: [
        { flag_key: PHIL_ACTORS_RUNTIME_CAPABILITY, enabled: false },
        { flag_key: PHIL_PAGE_CAPABILITY, enabled: false },
        { flag_key: 'rail.four_rooms', enabled: true },
      ],
      error: null,
    });

    await waitFor(() => {
      expect(screen.getByTestId('org-dark-flags').textContent).toBe(
        'false,true,false,true,true,true',
      );
    });
  });

  it('enforces org_feature_flags enabled = false as a kill switch over profile and team capabilities, and fails closed on fetch error or demo mode', async () => {
    function KillSwitchProbe() {
      const ws = useWorkspace() as {
        philActorsRuntimeEnabled?: boolean;
        philMonitorsV1Enabled?: boolean;
        isOrgFlagEnabled?: (flagKey: string) => boolean;
      };
      return (
        <span data-testid="kill-switch-flags">
          {[
            Boolean(ws.philActorsRuntimeEnabled),
            Boolean(ws.philMonitorsV1Enabled),
            Boolean(ws.isOrgFlagEnabled?.(PHIL_ACTORS_RUNTIME_CAPABILITY)),
          ].join(',')}
        </span>
      );
    }

    // 1. Kill switch overrides profile + active team capabilities while preserving un-overridden capability
    listOrgFlagsMock.mockResolvedValueOnce({
      data: [{ flag_key: PHIL_ACTORS_RUNTIME_CAPABILITY, enabled: false }],
      error: null,
    });
    profileMock.profile = {
      id: 'user_owner_1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np_1',
      capabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY, PHIL_MONITORS_V1_CAPABILITY],
    };
    const qcKill = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qcKill}>
        <WorkspaceProvider
          nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'pro', country: 'US' }}
          team={[
            {
              profile_id: 'user_owner_1',
              role: 'founder',
              status: 'active',
              capabilities: [PHIL_ACTORS_RUNTIME_CAPABILITY],
            },
          ]}
        >
          <KillSwitchProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('kill-switch-flags').textContent).toBe('false,true,false');
    });
    cleanup();

    // 2. Fetch error fails closed even when profile capabilities list the dark flags
    listOrgFlagsMock.mockResolvedValueOnce({
      data: [],
      error: new Error('db unavailable'),
    });
    const qcError = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qcError}>
        <WorkspaceProvider
          nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'pro', country: 'US' }}
          team={[{ profile_id: 'user_owner_1', role: 'founder', status: 'active' }]}
        >
          <KillSwitchProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('kill-switch-flags').textContent).toBe('false,false,false');
    });
    cleanup();

    // 3. Demo mode stays closed without querying org_feature_flags
    listOrgFlagsMock.mockClear();
    authMock.user = null;
    const qcDemo = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qcDemo}>
        <WorkspaceProvider nonprofit={{ id: 'np_1', plan_type: 'verified', country: 'US' }}>
          <KillSwitchProbe />
        </WorkspaceProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('kill-switch-flags').textContent).toBe('false,false,false');
    expect(listOrgFlagsMock).not.toHaveBeenCalled();
  });

  it('allows @mindlight.studio teammates to preview dark flags in-session while ignoring overrides for customers', () => {
    function InternalPreviewProbe() {
      const ws = useWorkspace() as {
        isInternalMindlightUser?: boolean;
        isOrgFlagEnabled?: (flagKey: string) => boolean;
        setInternalFlagPreview?: (flagKey: string, enabled: boolean | null) => void;
        clearInternalFlagPreviews?: () => void;
      };
      return (
        <div>
          <span data-testid="preview-state">
            {[
              Boolean(ws.isInternalMindlightUser),
              Boolean(ws.isOrgFlagEnabled?.('rail.four_rooms')),
              Boolean(ws.isOrgFlagEnabled?.('phil_gemma4_v8_multilora')),
            ].join(',')}
          </span>
          <button
            type="button"
            data-testid="btn-enable-four-rooms"
            onClick={() => ws.setInternalFlagPreview?.('rail.four_rooms', true)}
          >
            enable
          </button>
          <button
            type="button"
            data-testid="btn-enable-all"
            onClick={() => ws.setInternalFlagPreview?.('*', true)}
          >
            enable-all
          </button>
          <button
            type="button"
            data-testid="btn-clear"
            onClick={() => ws.clearInternalFlagPreviews?.()}
          >
            clear
          </button>
        </div>
      );
    }

    // Customer account ignores pre-existing localStorage preview overrides completely
    window.localStorage.setItem(
      INTERNAL_PREVIEW_STORAGE_KEY,
      JSON.stringify({ 'rail.four_rooms': true, phil_gemma4_v8_multilora: false, '*': true }),
    );
    authMock.user = { id: 'user_owner_1', email: 'founder@rivertown.org' };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'pro', country: 'US' }}
      >
        <InternalPreviewProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('preview-state').textContent).toBe('false,false,true');
    cleanup();

    // @mindlight.studio teammate starts dark on ring_0 flags and on for ring_2 flags when storage is empty, then toggles overrides reactively
    window.localStorage.removeItem(INTERNAL_PREVIEW_STORAGE_KEY);
    authMock.user = { id: 'ml_staff_1', email: 'Dishant@mindlight.studio' };
    render(
      <WorkspaceProvider
        nonprofit={{ id: 'np_1', owner_id: 'user_owner_1', plan_type: 'pro', country: 'US' }}
      >
        <InternalPreviewProbe />
      </WorkspaceProvider>,
    );
    expect(screen.getByTestId('preview-state').textContent).toBe('true,false,true');

    act(() => {
      screen.getByTestId('btn-enable-four-rooms').click();
    });
    expect(screen.getByTestId('preview-state').textContent).toBe('true,true,true');

    act(() => {
      screen.getByTestId('btn-enable-all').click();
    });
    expect(screen.getByTestId('preview-state').textContent).toBe('true,true,true');

    act(() => {
      screen.getByTestId('btn-clear').click();
    });
    expect(screen.getByTestId('preview-state').textContent).toBe('true,false,true');
  });
});
