import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  MemoryRouter,
  Route,
  Routes,
  useLocation,
  useNavigationType,
  useSearchParams,
} from 'react-router';
import React from 'react';

// ── Mock external dependencies ──────────────────────────────────────────────

const mockNavigate = vi.fn();
const mockUser = { id: 'user-1', email: 'test@example.com' };
let mockProfile = {
  id: 'user-1',
  user_type: 'nonprofit_admin',
  nonprofit_id: 'np-test-1',
  capabilities: [],
};
let mockProfileLoading = false;
const mockNonprofit = {
  id: 'np-test-1',
  name: 'Test Nonprofit',
  plan_type: 'free',
  logo_url: null,
  location: { city: 'LA', state: 'CA' },
  focus_areas: ['education'],
};

vi.mock('react-router', async () => {
  const actual = await vi.importActual('react-router');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@contexts/AuthContext', () => ({
  useAuth: vi.fn(() => ({ user: mockUser })),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: vi.fn(() => ({ profile: mockProfile, profileLoading: mockProfileLoading })),
}));

vi.mock('@data/dev_test_nonprofit', () => ({
  isTestNonprofit: vi.fn(() => false),
  PUBLIC_TEST_NONPROFIT_ID: 'test-np-id',
}));

vi.mock('@lib/monitoring', () => ({
  trackEvent: vi.fn(),
  captureError: vi.fn(),
}));

// The receipt door (DR-007), mocked at the module boundary. One stable object,
// which is the contract the provider keeps (`Toast.test.tsx`).
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn() }));
vi.mock('@components/ui/Toast', () => ({ useToast: () => toast }));

const DOOR_UUID = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';

vi.mock('@api', () => ({
  dashboardApi: {
    // The real one swaps a uuid alias for its text id and passes text through.
    resolveDoorNonprofitId: vi.fn((id: string | undefined) =>
      Promise.resolve(id === DOOR_UUID ? 'np-test-1' : id || null),
    ),
    getNonprofit: vi.fn(() => Promise.resolve({ data: mockNonprofit })),
    fetchAllModuleData: vi.fn(() =>
      Promise.resolve({
        events: [{ id: 'e1', title: 'Fundraiser' }],
        team: [{ profile_id: 'user-1', role: 'founder' }],
        invitations: [],
        donations: [{ id: 'd1', amount: 100 }],
        volunteers: [],
        toolkitData: {
          social: [],
          media: [],
          strategy: [],
          board: [],
          grants: [],
          outputs: [],
          volunteers: [],
        },
        tickets: [],
        rsvps: [],
      }),
    ),
    uploadAsset: vi.fn(),
  },
  grantsApi: {
    queryOpportunities: vi.fn(() => Promise.resolve({ data: [] })),
    queryNonprofitGrants: vi.fn(() => Promise.resolve({ data: [] })),
    queryApplications: vi.fn(() => Promise.resolve({ data: [] })),
    listApplicationsEnriched: vi.fn(() => Promise.resolve({ data: [] })),
  },
  campaignsApi: {
    queryCampaigns: vi.fn(() => Promise.resolve({ data: [] })),
  },
}));

import { useDashboardData } from './useDashboardData';
import { dashboardApi } from '@api';
import { trackEvent } from '@lib/monitoring';
const mockedDashboardApi = dashboardApi as unknown as {
  getNonprofit: ReturnType<typeof vi.fn>;
  fetchAllModuleData: ReturnType<typeof vi.fn>;
};

// ── Wrapper with QueryClient + MemoryRouter ─────────────────────────────────

const createWrapper = (initialRoute = '/dashboard/np-test-1') => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return ({ children }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route path="/dashboard/:id" element={children} />
          <Route path="/dashboard" element={children} />
          <Route path="/map" element={children} />
          <Route path="/claim" element={children} />
          <Route path="/" element={children} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

/** Read the live URL beside the hook, so the `?tab=` mirror can be asserted. */
function UrlProbe() {
  const [params] = useSearchParams();
  const location = useLocation();
  const navigationType = useNavigationType();
  return (
    <>
      <div data-testid="url-tab">{params.get('tab') ?? ''}</div>
      <div data-testid="url-search">{location.search}</div>
      <div data-testid="url-navigation-type">{navigationType}</div>
    </>
  );
}

const createProbedWrapper = (initialRoute: string) => {
  const qc = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return ({ children }) => (
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialRoute]}>
        <Routes>
          <Route
            path="/dashboard/:id"
            element={
              <>
                <UrlProbe />
                {children}
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>
  );
};

// ── Tests ───────────────────────────────────────────────────────────────────

describe('useDashboardData', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    mockNavigate.mockReset();
    mockProfile = {
      id: 'user-1',
      user_type: 'nonprofit_admin',
      nonprofit_id: 'np-test-1',
      capabilities: [],
    };
    mockProfileLoading = false;
  });

  // ── Tab State ──

  it('initializes activeTab from localStorage or defaults to "phil"', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    expect(result.current.activeTab).toBe('phil');
  });

  it('persists activeTab to localStorage on change', async () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    act(() => {
      result.current.setActiveTab('events');
    });

    expect(result.current.activeTab).toBe('events');
    expect(localStorage.getItem('mindlight_active_dashboard_tab')).toBe('events');
  });

  it('restores persisted tab from localStorage', () => {
    localStorage.setItem('mindlight_active_dashboard_tab', 'grants');

    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    expect(result.current.activeTab).toBe('grants');
  });

  it('falls back to Phil when a retired legacy overview tab is in localStorage', () => {
    localStorage.setItem('mindlight_active_dashboard_tab', 'overview');

    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    expect(result.current.activeTab).toBe('phil');
  });

  // ── The URL address (DR-010, D1.5b) ──

  it('boots on the ?tab= address over the persisted tab, so a bookmark lands', () => {
    localStorage.setItem('mindlight_active_dashboard_tab', 'grants');

    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard/np-test-1?tab=donors:segments'),
    });

    expect(result.current.activeTab).toBe('donors:segments');
  });

  it('honours the ?tab=verification return leg from Stripe', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard/np-test-1?tab=verification&stripe_connected=true'),
    });

    expect(result.current.activeTab).toBe('verification');
  });

  it('mirrors the root workspace into ?tab= when the rail moves, and keeps other params', async () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createProbedWrapper('/dashboard/np-test-1?stripe_connected=true'),
    });

    act(() => {
      result.current.setActiveTab('events');
    });

    await vi.waitFor(() => {
      expect(screen.getByTestId('url-tab')).toHaveTextContent('events');
    });
    expect(screen.getByTestId('url-search')).toHaveTextContent('stripe_connected=true');
    expect(screen.getByTestId('url-navigation-type')).toHaveTextContent('REPLACE');
  });

  it('writes a sub-addressed tab (a Phil navigate) into ?tab=', async () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createProbedWrapper('/dashboard/np-test-1?tab=donors:today'),
    });

    act(() => {
      result.current.setActiveTab('donors:segments');
    });

    await vi.waitFor(() => {
      expect(screen.getByTestId('url-tab')).toHaveTextContent('donors:segments');
    });
  });

  it('leaves a user-chosen sub-tab in the URL when only the bare root is set', async () => {
    // The workspace nav hook wrote `donors:today`; the shell re-asserting the
    // bare root must not erase it, or every rail re-click would reset the tab.
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createProbedWrapper('/dashboard/np-test-1?tab=donors:today'),
    });

    act(() => {
      result.current.setActiveTab('donors');
    });

    expect(result.current.activeTab).toBe('donors');
    await vi.waitFor(() => {
      expect(screen.getByTestId('url-tab')).toHaveTextContent('donors:today');
    });
  });

  // ── Loading States ──

  it('starts with identityLoading and dataLoading as true', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    // On initial render, loading states should be true
    expect(result.current.identityLoading).toBe(true);
    expect(result.current.dataLoading).toBe(true);
  });

  // ── Data Fetching ──

  it('resolves nonprofit data and populates module state', async () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    // Wait for async data fetching to complete
    await vi.waitFor(() => {
      expect(result.current.identityLoading).toBe(false);
      expect(result.current.dataLoading).toBe(false);
    });

    expect(result.current.nonprofit).toEqual(mockNonprofit);
    expect(result.current.events).toHaveLength(1);
    expect(result.current.events[0].title).toBe('Fundraiser');
    expect(result.current.donations).toHaveLength(1);
    expect(result.current.team).toHaveLength(1);
  });

  it('calls dashboardApi.getNonprofit with the URL id', async () => {
    renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard/np-test-1'),
    });

    await vi.waitFor(() => {
      expect(dashboardApi.getNonprofit).toHaveBeenCalledWith('np-test-1');
    });
  });

  it('resolves a uuid door alias to the text id before loading the workspace', async () => {
    renderHook(() => useDashboardData(), {
      wrapper: createWrapper(`/dashboard/${DOOR_UUID}`),
    });

    await vi.waitFor(() => {
      expect(dashboardApi.getNonprofit).toHaveBeenCalledWith('np-test-1');
    });
    expect(dashboardApi.resolveDoorNonprofitId).toHaveBeenCalledWith(DOOR_UUID);
    expect(mockNavigate).not.toHaveBeenCalled();
  });

  it('refuses a uuid alias nobody carries through the unchanged membership check', async () => {
    const unknown = '00000000-0000-4000-8000-000000000000';
    renderHook(() => useDashboardData(), {
      wrapper: createWrapper(`/dashboard/${unknown}`),
    });

    await vi.waitFor(() => {
      // Not a member of that id, so the admin is sent to the canonical workspace.
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard/np-test-1', { replace: true });
    });
    expect(dashboardApi.getNonprofit).not.toHaveBeenCalled();
  });

  it('calls dashboardApi.fetchAllModuleData after identity resolves', async () => {
    renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard/np-test-1'),
    });

    await vi.waitFor(() => {
      expect(dashboardApi.fetchAllModuleData).toHaveBeenCalledWith('np-test-1');
    });
  });

  it('redirects logged-in donors without a workspace to the map', async () => {
    mockProfile = {
      id: 'user-1',
      user_type: 'donor',
      nonprofit_id: null,
      capabilities: [],
    };

    renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard'),
    });

    await vi.waitFor(() => {
      // Donors have no nonprofit workspace, so dashboardAccess routes them to
      // the screen that says so (reason 'donor_without_workspace'). Never
      // /access-retry, which would retry a lookup that is already correct.
      expect(mockNavigate).toHaveBeenCalledWith('/no-workspace', { replace: true });
    });

    expect(dashboardApi.getNonprofit).not.toHaveBeenCalled();
    expect(dashboardApi.fetchAllModuleData).not.toHaveBeenCalled();
  });

  it('redirects donor users with pending claims to the claim status view', async () => {
    mockProfile = {
      id: 'user-1',
      user_type: 'donor',
      nonprofit_id: null,
      capabilities: [],
    };
    localStorage.setItem(
      'pending_claim',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        autoApproved: false,
      }),
    );

    renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard/np-test-1'),
    });

    await vi.waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/onboarding?onboarding_status=pending', {
        replace: true,
      });
    });

    expect(dashboardApi.getNonprofit).not.toHaveBeenCalled();
    expect(dashboardApi.fetchAllModuleData).not.toHaveBeenCalled();
  });

  // ── Default Empty States ──

  it('initializes all module arrays as empty', () => {
    // Render before any async resolves
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    // Before data resolves, should be empty arrays
    expect(Array.isArray(result.current.events)).toBe(true);
    expect(Array.isArray(result.current.team)).toBe(true);
    expect(Array.isArray(result.current.donations)).toBe(true);
    expect(Array.isArray(result.current.volunteers)).toBe(true);
    expect(Array.isArray(result.current.tickets)).toBe(true);
    expect(Array.isArray(result.current.rsvps)).toBe(true);
  });

  it('initializes toolkitData with empty category arrays', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    expect(result.current.toolkitData).toEqual({
      social: [],
      media: [],
      strategy: [],
      board: [],
      grants: [],
      outputs: [],
      volunteers: [],
    });
  });

  // ── The receipt door ──

  it('no longer hands out a showToast: the hook is not a producer', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });
    expect(result.current).not.toHaveProperty('showToast');
  });

  // The return from Stripe Checkout is handled by WorkspaceProvider
  // (contexts/WorkspaceContext.tsx via hooks/useCheckoutReturn), not here.

  // ── Error Handling ──

  it('handles getNonprofit error gracefully', async () => {
    mockedDashboardApi.getNonprofit.mockRejectedValueOnce(new Error('Network error'));

    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    await vi.waitFor(() => {
      expect(result.current.identityLoading).toBe(false);
      expect(result.current.dataLoading).toBe(false);
    });

    // Should not crash, nonprofit remains null
    expect(result.current.nonprofit).toBeNull();
  });

  it('handles null nonprofit data from API', async () => {
    mockedDashboardApi.getNonprofit.mockResolvedValueOnce({ data: null });

    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    await vi.waitFor(() => {
      expect(result.current.dataLoading).toBe(false);
    });

    expect(result.current.nonprofit).toBeNull();
  });

  // ── fetchDashboardData (manual refresh) ──

  it('exposes fetchDashboardData as a callable function', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    expect(typeof result.current.fetchDashboardData).toBe('function');
  });

  // ── Return Shape ──

  it('returns the expected API surface', () => {
    const { result } = renderHook(() => useDashboardData(), {
      wrapper: createWrapper(),
    });

    const expected = [
      'activeTab',
      'setActiveTab',
      'nonprofit',
      'identityLoading',
      'dataLoading',
      'events',
      'team',
      'tickets',
      'rsvps',
      'donations',
      'volunteers',
      'invitations',
      'toolkitData',
      'fetchDashboardData',
    ];

    for (const key of expected) {
      expect(result.current).toHaveProperty(key);
    }
  });

  it('starts fetchAllModuleData in parallel with getNonprofit and fires boot prefetch hooks', async () => {
    let resolveNonprofit!: (value: { data: typeof mockNonprofit }) => void;
    mockedDashboardApi.getNonprofit.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveNonprofit = resolve;
        }),
    );
    const onIdentityResolved = vi.fn();
    const onBootSettled = vi.fn();

    const { result } = renderHook(() => useDashboardData({ onIdentityResolved, onBootSettled }), {
      wrapper: createWrapper('/dashboard/np-test-1?tab=grants'),
    });

    await vi.waitFor(() => {
      expect(mockedDashboardApi.getNonprofit).toHaveBeenCalledWith('np-test-1');
      // Module batch starts concurrently BEFORE getNonprofit resolves!
      expect(mockedDashboardApi.fetchAllModuleData).toHaveBeenCalledWith('np-test-1');
    });
    expect(onIdentityResolved).toHaveBeenCalledWith(expect.anything(), 'np-test-1', 'grants');
    expect(onBootSettled).not.toHaveBeenCalled();

    await act(async () => {
      resolveNonprofit({ data: mockNonprofit });
    });

    await vi.waitFor(() => {
      expect(result.current.dataLoading).toBe(false);
    });
    expect(onBootSettled).toHaveBeenCalledWith(expect.anything(), 'np-test-1', 'grants');
  });

  it('preserves ?tab= and overlay search params when redirecting bare /dashboard to canonical org', async () => {
    renderHook(() => useDashboardData(), {
      wrapper: createWrapper('/dashboard?tab=grants&memory=1'),
    });

    await vi.waitFor(() => {
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard/np-test-1?tab=grants&memory=1', {
        replace: true,
      });
    });
  });
});
