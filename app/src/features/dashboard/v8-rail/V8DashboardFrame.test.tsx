import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { DASHBOARD_PAGE_INSET } from '../v2/DashboardFrame/components/DashboardContentSurface';

const fn = vi.fn;
const dashboardState = vi.hoisted(() => ({
  userMenuOpen: false,
  philManagePage: false,
  nonprofitId: 'np-1',
}));
vi.mock('../v2/DashboardFrame/useDashboard', () => ({
  default: () => ({
    user: { id: 'u-1', email: 'ed@bayyouth.org', email_confirmed_at: '2026-01-01' },
    userMenuOpen: dashboardState.userMenuOpen,
    setUserMenuOpen: fn(),
    userMenuRef: { current: null },
    navigate: fn(),
    handleLogout: fn(),
    confirmLogoutModalOpen: false,
    setConfirmLogoutModalOpen: fn(),
    proceedWithLogout: fn(),
    unsavedItems: [],
    isSandboxHovered: false,
    setIsSandboxHovered: fn(),
  }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    allowedTabs: null,
    isDemoMode: false,
    isPro: false,
    isVerified: true,
    nonprofitId: dashboardState.nonprofitId,
    philManagePage: dashboardState.philManagePage,
  }),
}));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => ({
  WorkspacePhilSignalsProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  workspaceAccentVars: () => ({}),
  getPhilUiActionTargetTab: () => 'home',
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
}));
vi.mock('@features/skills', () => ({ SkillPalette: () => null }));
vi.mock('@config/workspaceRegistry', () => ({ LazyPhilConnectHost: () => null }));
vi.mock('../v2/DashboardFrame/components/SceneChrome', () => ({
  default: ({ memoryOpen }: { memoryOpen: boolean }) => (
    <div data-testid="memory-window" data-open={String(memoryOpen)} />
  ),
}));
vi.mock('@features/knowledge-hub', () => ({
  MemoryPageDoor: (p: { setActiveTab: (tab: string) => void }) => (
    <button type="button" data-testid="memory-page" onClick={() => p.setActiveTab('team')}>
      Memory page
    </button>
  ),
}));
vi.mock('../v2/DashboardFrame/components/ConfirmLogoutModal', () => ({
  default: () => null,
}));
vi.mock('../v2/TrialBanner', () => ({ default: () => null }));
vi.mock('../v2/TrialExpiredModal', () => ({ default: () => null }));
vi.mock('./V8SceneRail', () => ({
  V8SceneRail: ({
    orgLocation,
    orgLogoUrl,
    onOpenMemory,
    setActiveTab,
  }: {
    orgLocation?: string | null;
    orgLogoUrl?: string | null;
    onOpenMemory: () => void;
    setActiveTab: (tab: string) => void;
  }) => (
    <div data-testid="v8-rail-mock" data-loc={orgLocation ?? ''} data-logo={orgLogoUrl ?? ''}>
      <button type="button" onClick={onOpenMemory}>
        Memory and files
      </button>
      <button type="button" onClick={() => setActiveTab('grants')}>
        Grants
      </button>
    </div>
  ),
}));

import { V8DashboardFrame } from './V8DashboardFrame';
import { computeV8SurfaceStyle, resolveOrgLocation } from './useV8ShellEffects';
import { resolveOrgLogoUrl } from './v8RailHelpers';

function LocationSearchProbe() {
  const location = useLocation();
  return <div data-testid="router-search">{location.search}</div>;
}

describe('V8DashboardFrame and shell helpers', () => {
  it('resolves orgLocation, orgLogoUrl, and computes v8 surface scroll and inset rules', () => {
    expect(resolveOrgLocation({ city: 'Oakland', state: 'CA' })).toBe('Oakland, CA');
    expect(resolveOrgLocation({ location: { city: 'Berkeley', state: 'CA' } })).toBe(
      'Berkeley, CA',
    );
    expect(resolveOrgLocation({ location: { city: '', state: '' } })).toBeNull();
    expect(resolveOrgLogoUrl({ logo_url: 'https://cdn.example/logo.png' })).toBe(
      'https://cdn.example/logo.png',
    );
    expect(
      resolveOrgLogoUrl({
        id: 'harbor-civic-arts-youth',
        name: 'Harbor Civic Arts & Youth Center',
      }),
    ).toContain('data:image/svg+xml');
    expect(resolveOrgLogoUrl({ id: 'org-1', name: 'Other Org', logo_url: null })).toBeNull();
    for (const tab of [
      'home',
      'financials',
      'grants',
      'donors',
      'programs',
      'events',
      'campaigns',
      'verification',
    ]) {
      expect(computeV8SurfaceStyle(tab)).toEqual({ overflowY: 'auto', padding: 0 });
    }
    for (const tab of ['programs:workspace:123', 'team']) {
      expect(computeV8SurfaceStyle(tab)).toEqual({ overflowY: 'auto', padding: 0 });
    }
    expect(computeV8SurfaceStyle('team-chat')).toEqual({
      overflowY: 'hidden',
      padding: 0,
    });
    expect(computeV8SurfaceStyle('volunteers')).toEqual({
      overflowY: 'auto',
      padding: DASHBOARD_PAGE_INSET,
    });
  });

  it('renders the v8 morning shell, V8SceneRail with orgLocation, and content scroller', () => {
    render(
      <V8DashboardFrame
        activeTab="financials"
        setActiveTab={fn()}
        nonprofit={{
          id: 'np-1',
          name: 'Bay',
          city: 'Oakland',
          state: 'CA',
          logo_url: 'https://example.org/bay-logo.png',
        }}
      >
        <div>Body</div>
      </V8DashboardFrame>,
    );
    expect(screen.getByTestId('v8-dashboard-frame')).toHaveAttribute('data-v8-shell', 'true');
    expect(screen.getByTestId('v8-rail-mock')).toHaveAttribute('data-loc', 'Oakland, CA');
    expect(screen.getByTestId('v8-rail-mock')).toHaveAttribute(
      'data-logo',
      'https://example.org/bay-logo.png',
    );
    expect(screen.getByTestId('v8-content-surface-scroller').style.overflowY).toBe('auto');
  });

  it('opens MemoryPageDoor directly in V8 without flashing KnowledgeHub and persists ?memory=1 across reloads', () => {
    const setActiveTab = fn();
    const { unmount } = render(
      <MemoryRouter initialEntries={['/dashboard/np-1?tab=home']}>
        <LocationSearchProbe />
        <V8DashboardFrame activeTab="home" setActiveTab={setActiveTab} nonprofit={{ id: 'np-1' }}>
          <div>Home Body</div>
        </V8DashboardFrame>
      </MemoryRouter>,
    );

    expect(screen.queryByTestId('memory-page')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Memory and files' }));
    expect(screen.getByTestId('memory-window')).toHaveAttribute('data-open', 'false');
    expect(screen.getByTestId('memory-page')).toBeInTheDocument();
    expect(screen.queryByText('Home Body')).not.toBeInTheDocument();
    expect(screen.getByTestId('router-search')).toHaveTextContent('?tab=home&memory=1');
    expect(screen.getByTestId('v8-content-surface-scroller').style.padding).toBe('0px');
    unmount();

    // Simulate browser reload on ?tab=home&memory=1 while org identity is still resolving
    dashboardState.nonprofitId = 'unclaimed-user-dashboard';
    try {
      const reloaded = render(
        <MemoryRouter initialEntries={['/dashboard/np-1?tab=home&memory=1']}>
          <LocationSearchProbe />
          <V8DashboardFrame
            activeTab="home"
            setActiveTab={setActiveTab}
            nonprofit={{ id: 'unclaimed-user-dashboard' }}
          >
            <div>Home Body</div>
          </V8DashboardFrame>
        </MemoryRouter>,
      );
      expect(screen.queryByText('Home Body')).not.toBeInTheDocument();
      expect(screen.getByTestId('memory-window')).toHaveAttribute('data-open', 'false');
      expect(screen.getByRole('status', { name: 'Loading Memory' })).toBeInTheDocument();

      dashboardState.nonprofitId = 'np-1';
      reloaded.rerender(
        <MemoryRouter initialEntries={['/dashboard/np-1?tab=home&memory=1']}>
          <LocationSearchProbe />
          <V8DashboardFrame activeTab="home" setActiveTab={setActiveTab} nonprofit={{ id: 'np-1' }}>
            <div>Home Body</div>
          </V8DashboardFrame>
        </MemoryRouter>,
      );
      expect(screen.getByTestId('memory-page')).toBeInTheDocument();

      // Navigating to Grants clears ?memory=1 and shows the workspace body
      fireEvent.click(screen.getByRole('button', { name: 'Grants' }));
      expect(setActiveTab).toHaveBeenCalledWith('grants');
      expect(screen.queryByTestId('memory-page')).not.toBeInTheDocument();
      expect(screen.getByTestId('router-search')).toHaveTextContent('?tab=home');

      // An Edit door inside MemoryPageDoor also closes Memory and navigates
      fireEvent.click(screen.getByRole('button', { name: 'Memory and files' }));
      fireEvent.click(screen.getByTestId('memory-page'));
      expect(setActiveTab).toHaveBeenCalledWith('team');
      expect(screen.queryByTestId('memory-page')).not.toBeInTheDocument();
      reloaded.unmount();
    } finally {
      dashboardState.nonprofitId = 'np-1';
    }
  });

  it('steps the Phil bar back while the account menu is open', () => {
    const root = document.documentElement;
    const frame = () => (
      <V8DashboardFrame activeTab="grants" setActiveTab={fn()} nonprofit={{ id: 'np-1' }}>
        <div>Body</div>
      </V8DashboardFrame>
    );
    try {
      dashboardState.userMenuOpen = true;
      const { rerender, unmount } = render(frame());
      expect(root).toHaveAttribute('data-ml-rail-overlay', 'true');

      dashboardState.userMenuOpen = false;
      rerender(frame());
      expect(root).not.toHaveAttribute('data-ml-rail-overlay');
      unmount();
    } finally {
      dashboardState.userMenuOpen = false;
    }
  });

  it('opens the floating Phil island on open-phil without leaving the active workspace', () => {
    const setActiveTab = fn();
    const islandListener = fn();
    window.addEventListener('ml-open-phil-island', islandListener);
    try {
      sessionStorage.removeItem('mindlight_phil_handoff');
      render(
        <V8DashboardFrame activeTab="donors" setActiveTab={setActiveTab} nonprofit={{ id: 'np-1' }}>
          <div>Donors Body</div>
        </V8DashboardFrame>,
      );

      act(() => {
        window.dispatchEvent(
          new CustomEvent('open-phil', { detail: { prompt: 'Ask about donor gifts' } }),
        );
      });

      expect(setActiveTab).not.toHaveBeenCalledWith('phil');
      expect(islandListener).toHaveBeenCalledTimes(1);
      expect(JSON.parse(sessionStorage.getItem('mindlight_phil_handoff') ?? '{}')).toMatchObject({
        prompt: 'Ask about donor gifts',
      });
    } finally {
      window.removeEventListener('ml-open-phil-island', islandListener);
      sessionStorage.removeItem('mindlight_phil_handoff');
    }
  });

  it('redirects bare phil to home when phil.manage_page is enabled without touching phil:overview', () => {
    try {
      dashboardState.philManagePage = false;
      const setDarkBare = fn();
      render(
        <V8DashboardFrame activeTab="phil" setActiveTab={setDarkBare} nonprofit={{ id: 'np-1' }}>
          <div>Dark Phil</div>
        </V8DashboardFrame>,
      );
      expect(setDarkBare).not.toHaveBeenCalledWith('home');

      dashboardState.philManagePage = true;
      const setBare = fn();
      render(
        <V8DashboardFrame activeTab="phil" setActiveTab={setBare} nonprofit={{ id: 'np-1' }}>
          <div>Body</div>
        </V8DashboardFrame>,
      );
      expect(setBare).toHaveBeenCalledWith('home');

      const setOverview = fn();
      render(
        <V8DashboardFrame
          activeTab="phil:overview"
          setActiveTab={setOverview}
          nonprofit={{ id: 'np-1' }}
        >
          <div>Phil Page</div>
        </V8DashboardFrame>,
      );
      expect(setOverview).not.toHaveBeenCalledWith('home');
    } finally {
      dashboardState.philManagePage = false;
    }
  });
});
