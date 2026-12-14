import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '@/test/fixtures';
import LegacyDashboardFrame from './v2/DashboardFrame';
import { StakeholderPrincipalProvider } from '@contexts/StakeholderPrincipalContext';
import * as stakeholderPrincipals from '@api/domains/stakeholderPrincipals';
import NonprofitDashboardV2 from './NonprofitDashboardV2';

const createDashboardState = (overrides: Record<string, unknown> = {}) => ({
  identityLoading: false,
  dataLoading: false,
  activeTab: 'phil',
  setActiveTab: vi.fn(),
  nonprofit: { id: 'np-1', name: 'Test NP' },
  events: [],
  team: [],
  tickets: [],
  rsvps: [],
  donations: [],
  volunteers: [],
  toolkitData: {},
  fetchDashboardData: vi.fn(),
  ...overrides,
});

let mockDashboardState: ReturnType<typeof createDashboardState>;
const useDashboardDataSpy = vi.fn((_opts?: unknown) => mockDashboardState);

vi.mock('./v2/DashboardFrame', () => ({
  __esModule: true,
  default: ({ children }: { children: React.ReactNode }) => (
    <div data-testid="dashboard-frame">{children}</div>
  ),
}));

vi.mock('./v8-rail/V8DashboardFrame', () => ({
  V8DashboardFrame: ({
    children,
    populatedTabs,
    nonprofit,
  }: {
    children: React.ReactNode;
    populatedTabs?: readonly string[] | null;
    nonprofit?: { id?: string } | null;
  }) => (
    <div
      data-testid="v8-dashboard-frame"
      data-populated-tabs={Array.isArray(populatedTabs) ? populatedTabs.join(',') : ''}
      data-nonprofit-id={nonprofit === null ? 'null' : (nonprofit?.id ?? '')}
    >
      {children}
    </div>
  ),
}));

// The receipt door (DR-007), mocked at the module boundary: the shell opens it
// itself for the event gallery upload and hands nothing down.
vi.mock('@components/ui/Toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: { id: 'u1', email: 'test@example.com' } })),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: vi.fn(() => ({ profile: {} })),
}));

vi.mock('./v2/hooks/useDashboardData', () => ({
  useDashboardData: (opts?: unknown) => useDashboardDataSpy(opts),
}));

vi.mock('@features/public-giving', () => ({
  __esModule: true,
  DonationModal: () => null,
}));

vi.mock('./v2/DashboardViewManager', () => ({
  DashboardViewManager: ({
    activeTab,
    onInitialReady,
  }: {
    activeTab: string;
    onInitialReady?: () => void;
  }) => {
    React.useEffect(() => {
      onInitialReady?.();
    }, [onInitialReady]);

    return <div data-testid="dashboard-view-manager" data-active-tab={activeTab} />;
  },
}));

vi.mock('react-router', () => ({
  useNavigate: vi.fn(),
}));

describe('NonprofitDashboardV2', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockDashboardState = createDashboardState();
  });

  it('mounts V8DashboardFrame unconditionally on frame 1 without legacy frame flash or loader', () => {
    mockDashboardState = createDashboardState({ nonprofit: null, identityLoading: true });
    renderWithProviders(<NonprofitDashboardV2 />);

    expect(LegacyDashboardFrame).toBeDefined();
    expect(screen.getByTestId('v8-dashboard-frame')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-frame')).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-view-manager')).toBeInTheDocument();
    expect(screen.queryByTestId('auth-handoff-loader')).not.toBeInTheDocument();
  });

  it('renders the view manager for the active tab and wires boot prefetch callbacks', () => {
    mockDashboardState = createDashboardState({ activeTab: 'campaigns' });

    renderWithProviders(<NonprofitDashboardV2 />);

    expect(screen.getByTestId('dashboard-view-manager')).toHaveAttribute(
      'data-active-tab',
      'campaigns',
    );
    expect(useDashboardDataSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        onIdentityResolved: expect.any(Function),
        onBootSettled: expect.any(Function),
      }),
    );
  });

  it('clears the auth handoff from sessionStorage on mount', async () => {
    sessionStorage.setItem(
      'mindlight_auth_handoff',
      JSON.stringify({ destination: '/dashboard', landingTab: 'phil', startedAt: 123 }),
    );

    renderWithProviders(<NonprofitDashboardV2 />);

    await waitFor(() => {
      expect(sessionStorage.getItem('mindlight_auth_handoff')).toBeNull();
    });
  });

  it('passes only touched record tabs in populatedTabs so newly onboarded orgs start focused', () => {
    renderWithProviders(<NonprofitDashboardV2 />);
    expect(screen.getByTestId('v8-dashboard-frame')).toHaveAttribute('data-populated-tabs', 'home');

    mockDashboardState = createDashboardState({
      donations: [{ id: 'd-1', amount: 250 }],
      nonprofit: { id: 'np-1', name: 'Test NP', grants_count: 2 },
    });
    renderWithProviders(<NonprofitDashboardV2 />);
    expect(screen.getAllByTestId('v8-dashboard-frame')[1]).toHaveAttribute(
      'data-populated-tabs',
      'home,donors,financials,grants',
    );
  });

  it('mounts safely when nonprofit is null for an active non-nonprofit stakeholder principal', async () => {
    vi.spyOn(stakeholderPrincipals, 'listMyPrincipalMemberships').mockResolvedValue({
      data: [
        {
          id: 'mem-found-1',
          principalId: 'prin-found-1',
          userId: 'u1',
          roleTier: 'owner',
          title: 'Program Officer',
          isDefault: true,
          status: 'active',
          createdAt: '2026-12-05T00:00:00Z',
          principal: {
            id: 'prin-found-1',
            principalKind: 'foundation',
            displayName: 'Pacific Horizon Foundation',
            slug: 'pacific-horizon',
            linkedNonprofitId: null,
            ein: null,
            domain: null,
            metadata: {},
            createdBy: 'u1',
            createdAt: '2026-12-05T00:00:00Z',
            updatedAt: '2026-12-05T00:00:00Z',
          },
        },
      ],
      error: null,
    });
    vi.spyOn(stakeholderPrincipals, 'listBilateralGrantsForPrincipal').mockResolvedValue({
      data: [],
      error: null,
    });

    mockDashboardState = createDashboardState({ nonprofit: null, activeTab: 'rfps' });

    renderWithProviders(
      <StakeholderPrincipalProvider enabled userId="u1">
        <NonprofitDashboardV2 />
      </StakeholderPrincipalProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('v8-dashboard-frame')).toHaveAttribute('data-nonprofit-id', 'null');
    });
    expect(screen.getByTestId('dashboard-view-manager')).toHaveAttribute('data-active-tab', 'rfps');
  });
});
