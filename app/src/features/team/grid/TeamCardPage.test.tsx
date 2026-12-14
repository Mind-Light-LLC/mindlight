import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { TEAM_FIXTURE_NOW, teamPageFixture } from './data/teamPageFixture';

const mocks = vi.hoisted(() => ({
  boardList: vi.fn(),
  outboundList: vi.fn(),
  routingLoad: vi.fn(),
  orgFacts: vi.fn(),
  fieldReportsList: vi.fn(),
  flagEnabled: true,
  orgRecordModelV2Enabled: false,
  fieldReportsEnabled: true,
}));

vi.mock('@api', () => ({
  boardItemsApi: { list: (...args: unknown[]) => mocks.boardList(...args) },
  outboundMessagesApi: { listForNonprofit: (...args: unknown[]) => mocks.outboundList(...args) },
  capabilityRoutesApi: { load: (...args: unknown[]) => mocks.routingLoad(...args) },
  orgAssertionsApi: { listOrgRecordFacts: (...args: unknown[]) => mocks.orgFacts(...args) },
  fieldProposalReviewApi: {
    listPending: (...args: unknown[]) => mocks.fieldReportsList(...args),
  },
  teamApi: {
    listVolunteers: vi.fn().mockResolvedValue({ data: [], error: null }),
  },
  workspaceCardLayoutApi: {},
  workspaceWorkflowPlacementApi: {},
}));

vi.mock('@features/feature-flags', () => ({
  useOrgFeatureFlag: (key: string, orgId?: string) =>
    key === 'team.card_grid' && Boolean(orgId) ? mocks.flagEnabled : false,
}));

vi.mock('@features/outbound', () => ({ isOutboundApprovalEnabled: () => true }));

vi.mock('@features/field-reports', () => ({
  isFieldReportReviewEnabled: () => mocks.fieldReportsEnabled,
  useEnrolledFieldWorkerCount: () => 2,
  FieldReportReviewQueue: () => <div data-testid="popup-field-reports" />,
}));

vi.mock('@features/volunteers', () => ({
  VolunteersOverviewSubtab: () => <div data-testid="popup-vol-overview" />,
  VolunteersPeopleSubtab: () => <div data-testid="popup-vol-people" />,
  VolunteersOpportunitiesSubtab: () => <div data-testid="popup-vol-opportunities" />,
}));

vi.mock('@features/phil', () => ({
  DASHBOARD_TAB_ACCENTS: { team: '#6366f1' },
  workspaceAccentVars: (tab: string) => ({
    '--ml-workspace-accent': tab === 'team' ? '#6366f1' : '',
  }),
}));

vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'profile-team-maya' } }),
}));
vi.mock('@contexts/WorkspaceContext', () => ({
  useWorkspace: () => ({
    nonprofitId: 'org-fixture',
    userRole: 'admin',
    orgRecordModelV2Enabled: mocks.orgRecordModelV2Enabled,
  }),
}));

const fixtureSnapshot = teamPageFixture();

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({
    nonprofit: { id: 'org-fixture', name: 'Harbor Civic Arts' },
    team: fixtureSnapshot.team,
    invitations: fixtureSnapshot.invitations,
    refresh: vi.fn(),
    isOwner: true,
    volunteers: [],
  }),
}));

vi.mock('../internal/components/DirectorySubtab', () => ({
  default: () => <div data-testid="popup-directory" />,
}));
vi.mock('../internal/components/routing/RoutingSubtab', () => ({
  RoutingSubtab: () => <div data-testid="popup-routing" />,
}));
vi.mock('../internal/components/board/BoardSubtab', () => ({
  BoardSubtab: () => <div data-testid="popup-board" />,
}));

import DefaultTeamCardPage, {
  TEAM_CARD_MODULES,
  TeamCardPage,
  askPhilAboutTeamCard,
  teamCardRegistry,
  useTeamCardGrid,
  visibleTeamCardModules,
  type TeamCardPageProps,
} from './TeamCardPage';

function LocationReadout() {
  return <span data-testid="router-search">{useLocation().search}</span>;
}

function FlagProbe({ nonprofitId }: { nonprofitId?: string | null }) {
  return <span data-testid="flag-probe">{String(useTeamCardGrid(nonprofitId))}</span>;
}

function renderTeamPage(props: TeamCardPageProps = {}, initialEntry = '/dashboard?tab=team') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <DefaultTeamCardPage {...props} />
        <LocationReadout />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('TeamCardPage', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TEAM_FIXTURE_NOW);
    const fx = teamPageFixture();
    mocks.flagEnabled = true;
    mocks.orgRecordModelV2Enabled = false;
    mocks.fieldReportsEnabled = true;
    mocks.boardList.mockResolvedValue({ data: fx.board, error: null });
    mocks.outboundList.mockResolvedValue({ data: [{ status: 'staged' }], error: null });
    mocks.routingLoad.mockResolvedValue({ data: fx.routing, error: null });
    mocks.orgFacts.mockResolvedValue({ data: fx.orgFacts, error: null });
    mocks.fieldReportsList.mockResolvedValue({ data: { proposals: fx.fieldReports }, error: null });
  });

  afterEach(() => {
    resetOverlayRuntime();
    vi.useRealTimers();
    vi.clearAllMocks();
  });

  it('exports identical default and named TeamCardPage plus useTeamCardGrid behind team.card_grid', () => {
    expect(DefaultTeamCardPage).toBe(TeamCardPage);
    expect(teamCardRegistry().page).toBe('team');
    expect(teamCardRegistry().modules.size).toBe(TEAM_CARD_MODULES.length);
    expect(
      visibleTeamCardModules({ orgRecordVisible: false, fieldReportsEnabled: false }).map(
        (m) => m.card.key,
      ),
    ).toEqual(['board', 'routing', 'staff', 'volunteers', 'opportunities']);

    const { rerender } = render(<FlagProbe nonprofitId="org-fixture" />);
    expect(screen.getByTestId('flag-probe')).toHaveTextContent('true');
    mocks.flagEnabled = false;
    rerender(<FlagProbe nonprofitId="org-fixture" />);
    expect(screen.getByTestId('flag-probe')).toHaveTextContent('false');
    mocks.flagEnabled = true;
    rerender(<FlagProbe nonprofitId={null} />);
    expect(screen.getByTestId('flag-probe')).toHaveTextContent('false');
  });

  it('renders v8 Team header, Arrange mode, Invite action, brief, and hides Leadership when orgRecordModelV2Enabled is off', async () => {
    renderTeamPage();
    expect(await screen.findByRole('heading', { name: 'Team' })).toBeInTheDocument();
    expect(screen.getByText('Roster, roles, volunteers, and org structure.')).toBeInTheDocument();
    expect(screen.getByText('Roster synced')).toBeInTheDocument();
    expect(screen.getByTestId('team-card-page')).toHaveStyle({
      '--ml-workspace-accent': '#6366f1',
    });
    expect(screen.getByTestId('team-card-page').querySelector('[data-page="team"]')).not.toBeNull();
    const arrangeBtn = await screen.findByTestId('grid-arrange');
    expect(arrangeBtn).toHaveTextContent('Arrange');
    fireEvent.click(arrangeBtn);
    expect(arrangeBtn).toHaveTextContent('Done');
    fireEvent.click(arrangeBtn);
    expect(arrangeBtn).toHaveTextContent('Arrange');

    await waitFor(() =>
      expect(screen.getByTestId('team-brief')).toHaveTextContent('2 of 3 wait on you'),
    );
    expect(screen.getByTestId('team-brief')).toHaveTextContent('1 of 7 seat vacant');
    expect(screen.getByTestId('team-brief')).toHaveTextContent('5 of 6 active on the team');

    const titles = screen.getAllByRole('article').map((a) => a.querySelector('h2')?.textContent);
    expect(titles).toEqual([
      'Board',
      'Routing',
      'Staff',
      'Volunteers',
      'Opportunities',
      'Field reports',
    ]);
    expect(mocks.orgFacts).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('team-invite-btn'));
    const staffLayer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(staffLayer).getByTestId('expanded-creator-studio')).toBeInTheDocument();
  });

  it('shows Leadership when orgRecordModelV2Enabled is on and navigates to Settings from its expanded stencil', async () => {
    mocks.orgRecordModelV2Enabled = true;
    const setActiveTab = vi.fn();
    renderTeamPage({ setActiveTab });

    expect(await screen.findByRole('heading', { name: 'Leadership' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('of 2 seats on record')).toBeInTheDocument());
    expect(screen.queryByText(/irs_990/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Open Leadership' }));
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(layer.getByTestId('expanded-dossier-split')).toBeInTheDocument();
    fireEvent.click(layer.getByRole('button', { name: /Board chair/i }));
    expect(layer.getAllByText(/From IRS 990/).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(layer.getAllByRole('button', { name: /Edit in Settings/ })[0]);
    expect(setActiveTab).toHaveBeenCalledWith('settings:org-profile');
  });

  it('supports deep links for active and retired Team tab ids and stays closed once dismissed', async () => {
    renderTeamPage({ routeTabId: 'team:outbound' }, '/dashboard?tab=team:outbound');
    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(layer).getByTestId('expanded-dossier-split')).toBeInTheDocument();
    expect(screen.getByTestId('router-search').textContent).toContain('card=board');
    expect(screen.getByTestId('router-search').textContent).toContain('tab=team');
    fireEvent.click(within(layer).getByRole('button', { name: /Collapse Board/i }));
    await waitFor(() =>
      expect(screen.queryByTestId('expanded-stencil-layer')).not.toBeInTheDocument(),
    );
  });

  it('opens Volunteers expanded stencil when linked via team:vol-people', async () => {
    renderTeamPage({}, '/dashboard?tab=team:vol-people');
    const layer = await screen.findByTestId('expanded-stencil-layer');
    expect(within(layer).getByTestId('expanded-dossier-split')).toBeInTheDocument();
  });

  it('reports failed reads honestly in both cards and the brief without faking zeros', async () => {
    mocks.boardList.mockResolvedValue({ data: null, error: new Error('down') });
    mocks.routingLoad.mockResolvedValue({ data: null, error: new Error('down') });
    renderTeamPage();

    expect(await screen.findByText('Board could not load. Nothing was changed.')).toBeVisible();
    expect(screen.getByText('Routing could not load. Nothing was changed.')).toBeVisible();
    expect(screen.getByTestId('team-brief')).toHaveTextContent(
      'Board and routing could not load right now.',
    );

    const asked = vi.fn();
    window.addEventListener('open-phil', asked);
    try {
      askPhilAboutTeamCard(TEAM_CARD_MODULES[0]!);
      expect(asked).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('open-phil', asked);
    }
  });
});
