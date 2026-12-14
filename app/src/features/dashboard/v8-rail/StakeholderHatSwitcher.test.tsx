import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrincipalMembership, StakeholderPrincipal, StakeholderPrincipalKind } from '@api';

const stakeholderState = vi.hoisted(() => ({
  memberships: [] as PrincipalMembership[],
  activeMembership: null as PrincipalMembership | null,
  activePrincipal: null as StakeholderPrincipal | null,
  principalKind: null as StakeholderPrincipalKind | null,
  targetNonprofitId: null as string | null,
  switchPrincipal: vi.fn<(id: string) => Promise<boolean>>(async () => true),
}));

vi.mock('@contexts/StakeholderPrincipalContext', () => ({
  useStakeholderPrincipal: () => ({
    memberships: stakeholderState.memberships,
    activeMembership: stakeholderState.activeMembership,
    activePrincipal: stakeholderState.activePrincipal,
    principalKind: stakeholderState.principalKind,
    activeRoleTier: stakeholderState.activeMembership?.roleTier ?? null,
    activeGrants: [],
    targetNonprofitId: stakeholderState.targetNonprofitId,
    workspaceScopeId:
      stakeholderState.targetNonprofitId ?? stakeholderState.activePrincipal?.id ?? null,
    grantedScopes: [],
    switchPrincipal: stakeholderState.switchPrincipal,
    selectTargetNonprofit: vi.fn(),
    refreshMemberships: vi.fn(async () => undefined),
    isLoading: false,
    error: null,
  }),
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: () => false,
}));
vi.mock('./v8CardPrefetch', () => ({
  prefetchV8WorkspacePage: vi.fn(),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => {
  const navPill = (id: string, label: string) => ({
    id,
    label,
    icon: ({ size = 14 }: { size?: number }) => <svg width={size} height={size} />,
  });
  return {
    WORKSPACE_NAV_PILLS: [
      navPill('home', 'Home'),
      navPill('financials', 'Finances'),
      navPill('grants', 'Grants'),
      navPill('donors', 'Donors'),
      navPill('programs', 'Programs'),
    ],
    useWorkspacePhilSignals: () => ({ tabSignals: {} }),
    usePhilApprovalBadge: () => ({ count: 0, routedToViewer: 0, loading: false, error: false }),
    philApprovalBadgeTitle: (_s: unknown, fb: string) => fb,
    openPhilCsvMapper: vi.fn(),
  };
});
vi.mock('react-i18next', () => ({
  initReactI18next: { type: '3rdParty', init: () => {} },
  useTranslation: () => ({ t: (k: string, o?: { defaultValue?: string }) => o?.defaultValue ?? k }),
}));
vi.mock('@features/phil-inbox/usePhilInbox', () => ({
  usePhilInbox: () => ({
    notices: [],
    unread: 0,
    loading: false,
    error: false,
    ready: true,
    scope: 'org-1',
    setRead: async () => undefined,
    markAllRead: async () => undefined,
  }),
}));
vi.mock('../v2/DashboardFrame/components/UserMenu', () => ({
  default: () => null,
}));

import { StakeholderHatSwitcher } from './StakeholderHatSwitcher';
import { V8SceneRail } from './V8SceneRail';

function makeMembership(
  id: string,
  kind: StakeholderPrincipalKind,
  displayName: string,
  roleTier: PrincipalMembership['roleTier'] = 'owner',
): PrincipalMembership {
  const principal: StakeholderPrincipal = {
    id: `prin-${id}`,
    principalKind: kind,
    displayName,
    slug: id,
    linkedNonprofitId: kind === 'nonprofit' ? 'np-1' : null,
    ein: null,
    domain: null,
    metadata: {},
    createdBy: 'u-1',
    createdAt: '2026-12-05T00:00:00Z',
    updatedAt: '2026-12-05T00:00:00Z',
  };
  return {
    id,
    principalId: principal.id,
    userId: 'u-1',
    roleTier,
    title: null,
    isDefault: false,
    status: 'active',
    createdAt: '2026-12-05T00:00:00Z',
    principal,
  };
}

const ALL_SIX_HATS: PrincipalMembership[] = [
  makeMembership('m-np', 'nonprofit', 'Bay Youth Garden', 'owner'),
  makeMembership('m-board', 'board', 'Narika Board', 'approver'),
  makeMembership('m-found', 'foundation', 'Pacific Horizon Foundation', 'admin'),
  makeMembership('m-corp', 'corporate', 'Acme Giving', 'admin'),
  makeMembership('m-donor', 'donor', 'Maya Chen Giving', 'owner'),
  makeMembership('m-pass', 'beneficiary', 'East Bay Pass', 'member'),
];

beforeEach(() => {
  window.localStorage.clear();
  stakeholderState.memberships = [];
  stakeholderState.activeMembership = null;
  stakeholderState.activePrincipal = null;
  stakeholderState.principalKind = null;
  stakeholderState.targetNonprofitId = null;
  stakeholderState.switchPrincipal.mockClear();
  stakeholderState.switchPrincipal.mockResolvedValue(true);
});

describe('StakeholderHatSwitcher and role-assembled V8SceneRail', () => {
  it('lists all 6 stakeholder hats with badges and real icons and switches in 1 click', async () => {
    const onSwitchHat = vi.fn(async () => true);
    render(
      <StakeholderHatSwitcher
        memberships={ALL_SIX_HATS}
        activeMembership={ALL_SIX_HATS[2]}
        activePrincipal={ALL_SIX_HATS[2].principal}
        fallbackName="Workspace"
        onSwitchHat={onSwitchHat}
      />,
    );

    expect(screen.getByTestId('stakeholder-hat-active-name')).toHaveTextContent(
      'Pacific Horizon Foundation',
    );
    expect(screen.getByTestId('stakeholder-hat-badge')).toHaveTextContent('Foundation');
    expect(screen.getByTestId('stakeholder-hat-active-icon').querySelector('svg')).not.toBeNull();

    fireEvent.click(screen.getByTestId('stakeholder-hat-switcher-trigger'));
    const menu = screen.getByTestId('stakeholder-hat-menu');
    expect(menu).toHaveTextContent('Nonprofit');
    expect(menu).toHaveTextContent('Board Seat');
    expect(menu).toHaveTextContent('Foundation');
    expect(menu).toHaveTextContent('Corporate CSR');
    expect(menu).toHaveTextContent('Personal Giving');
    expect(menu).toHaveTextContent('Mind Light Pass');

    // Keyboard navigation + 1-click switch to Corporate CSR
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    fireEvent.click(screen.getByTestId('stakeholder-hat-option-m-corp'));

    await waitFor(() => {
      expect(onSwitchHat).toHaveBeenCalledWith(ALL_SIX_HATS[3]);
    });
    expect(screen.queryByTestId('stakeholder-hat-menu')).toBeNull();
  });

  it('closes the hat dropdown on Escape and outside clicks', () => {
    const onSwitchHat = vi.fn(async () => true);
    render(
      <div>
        <StakeholderHatSwitcher
          memberships={ALL_SIX_HATS}
          activeMembership={ALL_SIX_HATS[0]}
          activePrincipal={ALL_SIX_HATS[0].principal}
          fallbackName="Workspace"
          onSwitchHat={onSwitchHat}
        />
        <div data-testid="hat-outside">Outside</div>
      </div>,
    );

    const trigger = screen.getByTestId('stakeholder-hat-switcher-trigger');
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByTestId('stakeholder-hat-menu')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('stakeholder-hat-menu')).toBeNull();
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(trigger);
    expect(screen.getByTestId('stakeholder-hat-menu')).toBeInTheDocument();
    fireEvent.mouseDown(screen.getByTestId('hat-outside'));
    expect(screen.queryByTestId('stakeholder-hat-menu')).toBeNull();
  });

  it('populates Primary and More rooms from roomsForStakeholder and keeps Memory, Files, and Settings in footer', async () => {
    stakeholderState.memberships = ALL_SIX_HATS;
    stakeholderState.activeMembership = ALL_SIX_HATS[2];
    stakeholderState.activePrincipal = ALL_SIX_HATS[2].principal;
    stakeholderState.principalKind = 'foundation';

    const setActiveTab = vi.fn();
    const onOpenMemory = vi.fn();
    const onOpenFiles = vi.fn();
    const onOpenSettings = vi.fn();

    render(
      <V8SceneRail
        activeTab="rfps"
        setActiveTab={setActiveTab}
        allowedTabs={null}
        orgId={null}
        orgLogoUrl={null}
        orgName={null}
        onOpenMemory={onOpenMemory}
        onOpenFiles={onOpenFiles}
        onOpenSettings={onOpenSettings}
      />,
    );

    expect(screen.getByTestId('stakeholder-hat-switcher')).toBeInTheDocument();
    expect(screen.getByTestId('stakeholder-hat-badge')).toHaveTextContent('Foundation');

    // Foundation primary rooms: home, rfps, grantees
    expect(screen.getByTestId('grid-nav-home')).toHaveTextContent('Home');
    expect(screen.getByTestId('grid-nav-rfps')).toHaveTextContent('Open calls');
    expect(screen.getByTestId('grid-nav-grantees')).toHaveTextContent('Grantee rooms');
    expect(screen.queryByTestId('grid-nav-finances')).toBeNull();

    // Collapsible More overflow rooms: reports, settings
    fireEvent.click(screen.getByTestId('scene-rail-more'));
    expect(screen.getByTestId('grid-nav-reports')).toHaveTextContent('Reports');
    expect(screen.getByTestId('grid-nav-settings')).toHaveTextContent('Settings');

    // Footer keeps Memory, Files, and Settings
    fireEvent.click(screen.getByTestId('scene-rail-memory'));
    expect(onOpenMemory).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('scene-rail-files'));
    expect(onOpenFiles).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByTestId('scene-rail-settings'));
    expect(onOpenSettings).toHaveBeenCalledTimes(1);

    // 1-click hat switch resets activeTab to 'home' via switchPrincipal
    fireEvent.click(screen.getByTestId('stakeholder-hat-switcher-trigger'));
    fireEvent.click(screen.getByTestId('stakeholder-hat-option-m-board'));
    await waitFor(() => {
      expect(stakeholderState.switchPrincipal).toHaveBeenCalledWith('m-board');
      expect(setActiveTab).toHaveBeenCalledWith('home');
    });
  });

  it('omits Principal Hat Switcher when the user has only one membership and renders org identity instead (VS-016)', () => {
    stakeholderState.memberships = [ALL_SIX_HATS[0]];
    stakeholderState.activeMembership = ALL_SIX_HATS[0];
    stakeholderState.activePrincipal = ALL_SIX_HATS[0].principal;
    stakeholderState.principalKind = 'nonprofit';

    render(
      <V8SceneRail
        activeTab="home"
        setActiveTab={vi.fn()}
        allowedTabs={null}
        orgId="np-1"
        orgLogoUrl={null}
        orgName="Bay Youth Garden"
      />,
    );

    expect(screen.queryByTestId('stakeholder-hat-switcher')).toBeNull();
    expect(screen.getByTestId('v8-rail-org-logo')).toBeInTheDocument();
  });
});
