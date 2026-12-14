import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { StakeholderPrincipal, StakeholderPrincipalKind } from '@api';

const state = vi.hoisted(() => ({
  nonprofitId: '' as string | undefined,
  activePrincipal: null as StakeholderPrincipal | null,
  principalKind: null as StakeholderPrincipalKind | null,
  targetNonprofitId: null as string | null,
  signalsScopeId: undefined as string | null | undefined,
  chromeNonprofit: null as { id: string; name?: string | null } | null,
  actionHostProps: null as {
    workspaceScopeId?: string | null;
    principalName?: string | null;
  } | null,
  askPhilSpy: vi.fn(),
}));

vi.mock('../v2/DashboardFrame/useDashboard', () => ({
  default: () => ({
    user: { id: 'u-found', email: 'program@horizon.org', email_confirmed_at: '2026-01-01' },
    userMenuOpen: false,
    setUserMenuOpen: vi.fn(),
    userMenuRef: { current: null },
    navigate: vi.fn(),
    handleLogout: vi.fn(),
    confirmLogoutModalOpen: false,
    setConfirmLogoutModalOpen: vi.fn(),
    proceedWithLogout: vi.fn(),
    unsavedItems: [],
    isSandboxHovered: false,
    setIsSandboxHovered: vi.fn(),
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    allowedTabs: null,
    isDemoMode: false,
    isPro: false,
    isVerified: true,
    nonprofitId: state.nonprofitId,
    philManagePage: false,
  }),
}));

vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => ({
    memberships: [],
    activeMembership: null,
    activePrincipal: state.activePrincipal,
    principalKind: state.principalKind,
    activeRoleTier: 'owner',
    activeGrants: [],
    targetNonprofitId: state.targetNonprofitId,
    workspaceScopeId: state.targetNonprofitId ?? state.activePrincipal?.id ?? null,
    grantedScopes: [],
    switchPrincipal: vi.fn(async () => true),
    selectTargetNonprofit: vi.fn(),
    refreshMemberships: vi.fn(async () => undefined),
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/skills', () => ({ SkillPalette: () => null }));
vi.mock('@config/workspaceRegistry', () => ({ LazyPhilConnectHost: () => null }));
vi.mock('../v2/TrialBanner', () => ({ default: () => null }));
vi.mock('../v2/DashboardFrame/components/SceneChrome', () => ({
  default: ({
    nonprofit,
    philOpen,
    filesOpen,
  }: {
    nonprofit: { id: string; name?: string | null };
    philOpen: boolean;
    filesOpen: boolean;
  }) => {
    state.chromeNonprofit = nonprofit;
    return (
      <div
        data-testid="scene-chrome-overlays"
        data-scope-id={nonprofit.id}
        data-scope-name={nonprofit.name ?? ''}
        data-phil-open={String(philOpen)}
        data-files-open={String(filesOpen)}
      />
    );
  },
}));
vi.mock('./V8SceneRail', () => ({
  V8SceneRail: ({ onOpenFiles }: { onOpenFiles?: () => void }) => (
    <div data-testid="v8-rail-stub">
      <button type="button" onClick={() => onOpenFiles?.()}>
        Open Files
      </button>
    </div>
  ),
}));
vi.mock('@features/phil', async () => {
  const actual = await vi.importActual<typeof import('@features/phil')>('@features/phil');
  return {
    ...actual,
    WorkspacePhilSignalsProvider: ({
      nonprofitId,
      children,
    }: {
      nonprofitId: string | null | undefined;
      children: React.ReactNode;
    }) => {
      state.signalsScopeId = nonprofitId;
      return <>{children}</>;
    },
    StakeholderPhilActionHost: (props: {
      workspaceScopeId?: string | null;
      principalName?: string | null;
    }) => {
      state.actionHostProps = props;
      return <div data-testid="stakeholder-phil-action-host" />;
    },
    useStakeholderPhilBridge: () => ({
      philRole: 'funder_verified',
      badgeLabel: 'Foundation',
      placeholder: 'Ask Phil about grantee rooms, open RFPs, or award milestones',
      starterPrompts: [],
      envelope: {},
      philSignals: {},
      askPhilFromStakeholderSurface: state.askPhilSpy,
      openPhilCitation: vi.fn(),
      openPhilActionReview: vi.fn(),
      openVolunteerWaiver: vi.fn(),
      openPhilCsvMapper: vi.fn(),
      closeStakeholderPhilModal: vi.fn(),
    }),
  };
});

import { V8DashboardFrame } from './V8DashboardFrame';

const FOUNDATION_PRINCIPAL: StakeholderPrincipal = {
  id: 'prin-horizon-1',
  principalKind: 'foundation',
  displayName: 'Pacific Horizon Foundation',
  slug: 'pacific-horizon',
  linkedNonprofitId: null,
  ein: '94-1234567',
  domain: 'horizon.org',
  metadata: {},
  createdBy: 'u-found',
  createdAt: '2026-12-05T00:00:00Z',
  updatedAt: '2026-12-05T00:00:00Z',
};

describe('V8DashboardFrame null-nonprofitId stakeholder safety and Phil mounts', () => {
  beforeEach(() => {
    state.nonprofitId = '';
    state.activePrincipal = FOUNDATION_PRINCIPAL;
    state.principalKind = 'foundation';
    state.targetNonprofitId = null;
    state.signalsScopeId = undefined;
    state.chromeNonprofit = null;
    state.actionHostProps = null;
    state.askPhilSpy.mockClear();
  });

  it('mounts SceneChromeOverlays, StakeholderPhilActionHost, SignalsProvider, and PhilPillBar when nonprofitId is null', () => {
    render(
      <V8DashboardFrame activeTab="rfps" setActiveTab={vi.fn()} nonprofit={null}>
        <div>Foundation RFP Room</div>
      </V8DashboardFrame>,
    );

    expect(state.signalsScopeId).toBe('prin-horizon-1');
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute(
      'data-scope-id',
      'prin-horizon-1',
    );
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute(
      'data-scope-name',
      'Pacific Horizon Foundation',
    );
    expect(screen.getByTestId('stakeholder-phil-action-host')).toBeInTheDocument();
    expect(state.actionHostProps).toEqual({
      workspaceScopeId: 'prin-horizon-1',
      principalName: 'Pacific Horizon Foundation',
    });

    // Renders PhilPillBar with the active stakeholder's tailored prompt placeholder
    const field = screen.getByTestId('phil-island-field') as HTMLTextAreaElement;
    expect(field.placeholder).toBe('Ask Phil about grantee rooms, open RFPs, or award milestones');

    // Sending a message dispatches askPhilFromStakeholderSurface and opens Phil Island
    fireEvent.change(field, { target: { value: 'Summarize Q4 grantee reports' } });
    fireEvent.click(screen.getByTestId('phil-island-send'));
    expect(state.askPhilSpy).toHaveBeenCalledWith('Summarize Q4 grantee reports');
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute('data-phil-open', 'true');

    // Opening Files from rail opens Files overlay cleanly
    fireEvent.click(screen.getByRole('button', { name: 'Open Files' }));
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute('data-files-open', 'true');
  });

  it('uses targetNonprofitId as workspaceScopeId when viewing through a bilateral grant and avoids duplicate PhilPillBar', () => {
    state.targetNonprofitId = 'np-grantee-7';
    render(
      <V8DashboardFrame activeTab="grantees" setActiveTab={vi.fn()} nonprofit={null}>
        <div>
          <div data-testid="phil-island-bar">
            <textarea data-testid="phil-island-field" placeholder="Ask Phil anything" />
          </div>
        </div>
      </V8DashboardFrame>,
    );

    expect(state.signalsScopeId).toBe('np-grantee-7');
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute(
      'data-scope-id',
      'np-grantee-7',
    );
    expect(screen.getByTestId('scene-chrome-overlays')).toHaveAttribute(
      'data-scope-name',
      'Pacific Horizon Foundation',
    );
    // Only one phil-island-bar in DOM, with placeholder upgraded to stakeholder prompt
    expect(screen.getAllByTestId('phil-island-bar')).toHaveLength(1);
    expect((screen.getByTestId('phil-island-field') as HTMLTextAreaElement).placeholder).toBe(
      'Ask Phil about grantee rooms, open RFPs, or award milestones',
    );
  });
});
