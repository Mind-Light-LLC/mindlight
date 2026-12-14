import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { i18n } from '@/i18n';
import { HomeView } from './HomeView';
import { countGiftsThisWeek, countObligationsDueIn30Days } from './today/todayModel';

const workspaceDataState = vi.hoisted(() => ({
  nonprofitId: 'np-1',
  nonprofitName: 'Test Org',
  planType: 'free',
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: {
      id: workspaceDataState.nonprofitId,
      name: workspaceDataState.nonprofitName,
      plan_type: workspaceDataState.planType,
    },
    user: { id: 'u-1' },
    profile: { user_type: 'nonprofit_admin' },
    team: [],
    events: [],
    donations: [],
    volunteers: [],
    invitations: [],
    rsvps: [],
    tickets: [],
    refresh: vi.fn(),
    isOwner: false,
    canManageOrganizationSettings: true,
  }),
}));

vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    userRole: 'executive_director',
    userCapabilities: [],
    isAdminOrFounder: true,
    isDemoMode: false,
    isFree: false,
    hasCapability: () => true,
  }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: { id: 'viewer-1', full_name: 'Dishant' } }),
}));

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => ({
  PhilIslandDock: () => <div data-testid="phil-island-dock" />,
  DASHBOARD_TAB_ACCENTS: {
    home: '#D4AF37',
    programs: '#059669',
    campaigns: '#2563EB',
    grants: '#9B59B6',
    financials: '#10B981',
  },
}));
vi.mock('@features/files', () => ({ FilesPanel: () => null }));
vi.mock('@features/knowledge-hub', () => ({ KnowledgeHub: () => null }));
vi.mock('@features/billing', () => ({ PhilUsageMeter: () => null }));

vi.mock('./grid/HomeCardPage', () => ({
  HomeCardPage: (props: Record<string, unknown>) => (
    <div
      data-testid="home-card-page"
      data-route={String(props.routeTabId)}
      data-nonprofit={String(props.nonprofitId)}
    >
      {String(props.firstName)} / {String(props.viewerRole)}
    </div>
  ),
}));

const program = {
  id: 'p1',
  nonprofitId: 'org',
  name: 'Tutoring Program',
  status: 'active',
  budget: 12000,
  focusArea: 'Education',
  startDate: '2024-01-15',
  beneficiariesServed: 40,
  updatedAt: '2026-06-16T12:00:00Z',
};

const apiState: {
  programs: unknown[];
  grants: unknown[];
  resolve: boolean;
} = {
  programs: [program],
  grants: [],
  resolve: true,
};

const trailReads = vi.hoisted(() => ({
  queryPrograms: vi.fn(),
  queryWorkspaceGrants: vi.fn(),
  queryDonationsSummary: vi.fn(),
}));

vi.mock('@api', () => ({
  queryPrograms: trailReads.queryPrograms,
  queryWorkspaceGrants: trailReads.queryWorkspaceGrants,
  queryDonationsSummary: trailReads.queryDonationsSummary,
  integrationsApi: {
    getNormalizedConnectorStatus: vi.fn(async () => []),
  },
  listLibraryItems: vi.fn(async () => ({ data: [], error: null })),
  intelligenceApi: {
    listWorkItems: vi.fn(async () => ({ data: [], error: null })),
  },
  orgActivityApi: {
    listOrgActivity: vi.fn(async () => ({ data: [], error: null })),
  },
}));

describe('HomeView', () => {
  beforeEach(async () => {
    workspaceDataState.nonprofitId = 'np-1';
    apiState.programs = [program];
    apiState.grants = [];
    apiState.resolve = true;
    trailReads.queryPrograms
      .mockReset()
      .mockImplementation(() =>
        apiState.resolve
          ? Promise.resolve({ data: apiState.programs, error: null })
          : new Promise(() => {}),
      );
    trailReads.queryWorkspaceGrants
      .mockReset()
      .mockImplementation(() =>
        apiState.resolve
          ? Promise.resolve({ data: apiState.grants, error: null })
          : new Promise(() => {}),
      );
    trailReads.queryDonationsSummary
      .mockReset()
      .mockImplementation(() => Promise.resolve({ data: null, error: null }));
    await i18n.changeLanguage('en');
    window.localStorage.clear();
  });

  it('mounts HomeCardPage immediately by default without waiting on org_feature_flags or firing legacy Trail queries', () => {
    render(<HomeView setActiveTab={vi.fn()} routeTabId="home:waiting" />);
    const page = screen.getByTestId('home-card-page');
    const scrollShell = screen.getByTestId('home-scroll-shell');
    expect(scrollShell.style.height).toBe('');
    expect(scrollShell.style.flexShrink).toBe('0');
    expect(page).toHaveAttribute('data-route', 'home:waiting');
    expect(page).toHaveAttribute('data-nonprofit', 'np-1');
    expect(page).toHaveTextContent('Dishant / executive_director');
    expect(screen.queryByTestId('today-view')).toBeNull();
    expect(screen.queryByTestId('org-record-home')).toBeNull();
    expect(trailReads.queryPrograms).not.toHaveBeenCalled();
    expect(trailReads.queryWorkspaceGrants).not.toHaveBeenCalled();
    expect(trailReads.queryDonationsSummary).not.toHaveBeenCalled();
  });

  it('renders a calm loading shell while nonprofit.id is unclaimed-user-dashboard without flashing legacy views or querying unclaimed-user-dashboard', () => {
    workspaceDataState.nonprofitId = 'unclaimed-user-dashboard';
    const view = render(<HomeView setActiveTab={vi.fn()} routeTabId="home" />);
    expect(screen.getByTestId('home-card-loading')).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'Loading Home cards' })).toBeInTheDocument();
    expect(screen.queryByTestId('home-card-page')).toBeNull();
    expect(screen.queryByTestId('today-view')).toBeNull();
    expect(screen.queryByTestId('org-record-home')).toBeNull();
    expect(trailReads.queryPrograms).not.toHaveBeenCalled();

    workspaceDataState.nonprofitId = 'np-resolved';
    view.rerender(<HomeView setActiveTab={vi.fn()} routeTabId="home" />);
    expect(screen.getByTestId('home-card-page')).toHaveAttribute('data-nonprofit', 'np-resolved');
    expect(screen.queryByTestId('home-card-loading')).toBeNull();
  });

  it('opens OrgRecordHome cleanly when ml_day_one_home === "1" is explicitly set', async () => {
    apiState.programs = [];
    apiState.grants = [];
    window.localStorage.setItem('ml_day_one_home', '1');
    render(<HomeView setActiveTab={vi.fn()} routeTabId="home" />);

    expect(await screen.findByTestId('org-record-home')).toBeInTheDocument();
    expect(screen.getByText('YOUR WORKSPACE')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Test Org');
    expect(screen.queryByTestId('home-card-page')).toBeNull();
    expect(screen.queryByTestId('today-view')).toBeNull();
    expect(trailReads.queryPrograms).toHaveBeenCalledTimes(1);
    expect(countGiftsThisWeek([])).toBe(0);
    expect(countObligationsDueIn30Days([])).toBe(0);
  });
});
