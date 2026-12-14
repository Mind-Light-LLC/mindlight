import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router';
import { isConfirmedNonprofitId, resetConfirmedNonprofitIdsForTests } from '@lib/dashboardPathFor';
import DashboardRedirect, {
  PROFILE_TIMEOUT_MS,
  dashboardProfileTimeoutPath,
} from './DashboardRedirect';

type Profile = {
  user_type: string;
  nonprofit_id: string | null;
  workspaceAccess?: {
    accessState: string;
    nonprofitId: string | null;
    identityType?: string;
    memberships?: Array<{ nonprofitId: string }>;
  };
};

const state = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  profile: null as Profile | null,
  profileLoading: false,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.user, loading: false }),
}));
vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: state.profile, profileLoading: state.profileLoading }),
}));
vi.mock('@lib/monitoring', () => ({ captureError: vi.fn(), trackEvent: vi.fn() }));

// The door alias table: UUID aliases resolve to their primary nonprofit.id; UUID
// primary keys (unmatched on public_id) and text ids pass straight through.
const ORG_B_UUID = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';
const UNKNOWN_UUID = '00000000-0000-4000-8000-000000000000';
const MEMBER_PRIMARY_UUID = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e';
const MEMBER_ALIAS_UUID = 'b9a477a5-9969-4d28-b9f9-397e33ac07a2';
const EXPLICIT_PRIMARY_UUID = 'c1295a65-f8e1-49ec-a21b-89c08fb5637d';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const resolveDoorNonprofitId = vi.hoisted(() =>
  vi.fn((id: string | undefined) => {
    if (id === '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b') return Promise.resolve('org-b');
    if (id === 'b9a477a5-9969-4d28-b9f9-397e33ac07a2') {
      return Promise.resolve('aa8145c3-81e8-4457-b148-d1b5ca55a65e');
    }
    return Promise.resolve(id || null);
  }),
);
vi.mock('@api', () => ({ dashboardApi: { resolveDoorNonprofitId } }));

function Destination() {
  const location = useLocation();
  return <output>{location.pathname + location.search + location.hash}</output>;
}

/** Mirrors DashboardDoor: unconfirmed UUIDs enter DashboardRedirect; confirmed ones open the workspace. */
function DoorOrDestination() {
  const { id } = useParams<{ id?: string }>();
  useLocation();
  const isUuid = typeof id === 'string' && UUID_RE.test(id);
  return isUuid && !isConfirmedNonprofitId(id) ? <DashboardRedirect /> : <Destination />;
}

function renderAt(path = '/dashboard?tab=financials:tax&year=2026#board-pack') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/dashboard" element={<DashboardRedirect />} />
        <Route path="/dashboard/:id" element={<DoorOrDestination />} />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

const landed = () => screen.findByRole('status');

describe('DashboardRedirect destination', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetConfirmedNonprofitIdsForTests();
    resolveDoorNonprofitId.mockClear();
    state.user = { id: 'user-1' };
    state.profile = { user_type: 'nonprofit_admin', nonprofit_id: 'org-a' };
    state.profileLoading = false;
  });

  it('keeps the requested Reporting tab, query parameters, and fragment', async () => {
    renderAt();
    expect(await landed()).toHaveTextContent(
      '/dashboard/org-a?tab=financials:tax&year=2026#board-pack',
    );
  });

  it('keeps the requested tab in the last active workspace when membership is active', async () => {
    state.profile = {
      user_type: 'nonprofit_admin',
      nonprofit_id: 'org-a',
      workspaceAccess: {
        accessState: 'active_admin',
        nonprofitId: 'org-a',
        memberships: [{ nonprofitId: 'org-a' }, { nonprofitId: 'org-b' }],
      },
    };
    localStorage.setItem('mindlight_active_workspace_id', 'org-b');
    renderAt('/dashboard?tab=financials:tax');
    expect(await landed()).toHaveTextContent('/dashboard/org-b?tab=financials:tax');
  });

  it('uses the ordinary dashboard destination without a query or fragment', async () => {
    renderAt('/dashboard');
    expect(await landed()).toHaveTextContent('/dashboard/org-a');
    expect(resolveDoorNonprofitId).toHaveBeenCalledWith(undefined);
  });

  it('does not forward finance parameters to a donor without workspace access', async () => {
    state.profile = { user_type: 'donor', nonprofit_id: null };
    renderAt();
    const status = await landed();
    expect(status).toHaveTextContent('/no-workspace');
    expect(status).not.toHaveTextContent('financials');
  });

  it('keeps pending-membership recovery parameters without the requested finance parameters', async () => {
    state.profile = {
      user_type: 'volunteer',
      nonprofit_id: null,
      workspaceAccess: { accessState: 'pending_member', nonprofitId: 'org-pending' },
    };
    renderAt();
    const status = await landed();
    expect(status).toHaveTextContent('/access-pending?nonprofitId=org-pending');
    expect(status).not.toHaveTextContent('financials');
  });

  it('still requires login', async () => {
    state.user = null;
    renderAt();
    expect(await landed()).toHaveTextContent('/login');
  });

  it('waits for the profile before choosing a workspace', () => {
    state.profileLoading = true;
    renderAt();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('renders a calm workspace loader while profileLoading is true without role="status"', () => {
    state.profileLoading = true;
    renderAt();
    const loader = screen.getByTestId('dashboard-redirect-loading');
    expect(loader).toBeVisible();
    expect(loader).toHaveAttribute('aria-busy', 'true');
    expect(loader).toHaveTextContent('Opening your workspace...');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps a signed-in session on the remembered workspace when the profile is slow', () => {
    state.profileLoading = true;
    state.profile = null;
    localStorage.setItem('mindlight_active_workspace_id', 'mind-light-test-nonprofit');
    vi.useFakeTimers();
    try {
      renderAt('/dashboard?tab=verification');
      act(() => {
        vi.advanceTimersByTime(PROFILE_TIMEOUT_MS);
      });
      expect(screen.getByRole('status')).toHaveTextContent(
        '/dashboard/mind-light-test-nonprofit?tab=verification',
      );
      expect(screen.getByRole('status')).not.toHaveTextContent('/onboarding');
      expect(screen.getByRole('status')).not.toHaveTextContent('/create-account');
    } finally {
      vi.useRealTimers();
    }
  });

  it('still starts account creation when a slow profile has no remembered workspace', () => {
    state.profileLoading = true;
    state.profile = null;
    vi.useFakeTimers();
    try {
      renderAt('/dashboard?tab=verification');
      act(() => {
        vi.advanceTimersByTime(PROFILE_TIMEOUT_MS);
      });
      expect(screen.getByRole('status')).toHaveTextContent('/create-account');
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('dashboardProfileTimeoutPath', () => {
  it('stays on the remembered workspace for a signed-in session and preserves the tab', () => {
    expect(
      dashboardProfileTimeoutPath({
        signedIn: true,
        activeWorkspaceId: 'mind-light-test-nonprofit',
        search: '?tab=verification',
        hash: '',
      }),
    ).toBe('/dashboard/mind-light-test-nonprofit?tab=verification');
  });

  it('does not reuse a remembered workspace for a signed-out session', () => {
    expect(
      dashboardProfileTimeoutPath({
        signedIn: false,
        activeWorkspaceId: 'mind-light-test-nonprofit',
        search: '',
        hash: '',
      }),
    ).toBe('/create-account');
  });
});

describe('DashboardRedirect uuid door alias', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    resetConfirmedNonprofitIdsForTests();
    resolveDoorNonprofitId.mockClear();
    state.user = { id: 'user-1' };
    state.profile = {
      user_type: 'nonprofit_admin',
      nonprofit_id: 'org-a',
      workspaceAccess: {
        accessState: 'active_admin',
        nonprofitId: 'org-a',
        memberships: [{ nonprofitId: 'org-a' }, { nonprofitId: 'org-b' }],
      },
    };
    state.profileLoading = false;
  });

  it('resolves a uuid alias to the member workspace it names, keeping query and fragment', async () => {
    renderAt(`/dashboard/${ORG_B_UUID}?tab=grants#drafts`);
    expect(await landed()).toHaveTextContent('/dashboard/org-b?tab=grants#drafts');
    expect(resolveDoorNonprofitId).toHaveBeenCalledWith(ORG_B_UUID);
  });

  it('refuses a uuid nobody carries through the unchanged membership check', async () => {
    renderAt(`/dashboard/${UNKNOWN_UUID}?tab=grants`);
    // Not a member of that id, so the person is sent to their canonical workspace.
    expect(await landed()).toHaveTextContent('/dashboard/org-a?tab=grants');
    expect(resolveDoorNonprofitId).toHaveBeenCalledWith(UNKNOWN_UUID);
  });

  it('sends a donor at a uuid alias to the no-workspace screen, never into the workspace', async () => {
    state.profile = { user_type: 'donor', nonprofit_id: null };
    renderAt(`/dashboard/${ORG_B_UUID}`);
    expect(await landed()).toHaveTextContent('/no-workspace');
  });

  it('still requires login before resolving an alias', async () => {
    state.user = null;
    renderAt(`/dashboard/${ORG_B_UUID}`);
    expect(await landed()).toHaveTextContent('/login');
    expect(resolveDoorNonprofitId).not.toHaveBeenCalled();
  });

  it('confirms a uuid primary key so public_id aliases, direct uuid links, and sticky /dashboard land on the workspace', async () => {
    state.profile = {
      user_type: 'nonprofit_admin',
      nonprofit_id: 'org-a',
      workspaceAccess: {
        accessState: 'active_admin',
        nonprofitId: 'org-a',
        memberships: [{ nonprofitId: 'org-a' }, { nonprofitId: MEMBER_PRIMARY_UUID }],
      },
    };

    const aliasRender = renderAt(`/dashboard/${MEMBER_ALIAS_UUID}?tab=grants`);
    expect(await landed()).toHaveTextContent(`/dashboard/${MEMBER_PRIMARY_UUID}?tab=grants`);
    expect(isConfirmedNonprofitId(MEMBER_PRIMARY_UUID)).toBe(true);
    expect(isConfirmedNonprofitId(MEMBER_ALIAS_UUID)).toBe(false);
    aliasRender.unmount();

    resetConfirmedNonprofitIdsForTests();
    const directRender = renderAt(`/dashboard/${MEMBER_PRIMARY_UUID}?tab=home`);
    expect(await landed()).toHaveTextContent(`/dashboard/${MEMBER_PRIMARY_UUID}?tab=home`);
    directRender.unmount();

    resetConfirmedNonprofitIdsForTests();
    localStorage.setItem('mindlight_active_workspace_id', MEMBER_PRIMARY_UUID);
    renderAt('/dashboard?tab=home');
    expect(await landed()).toHaveTextContent(`/dashboard/${MEMBER_PRIMARY_UUID}?tab=home`);
  });

  it('confirms an explicit uuid-keyed workspace for platform_admin even outside memberships', async () => {
    state.profile = {
      user_type: 'platform_admin',
      nonprofit_id: null,
      workspaceAccess: {
        accessState: 'platform_admin',
        identityType: 'platform_admin',
        nonprofitId: 'org-a',
        memberships: [{ nonprofitId: 'org-a' }],
      },
    };

    renderAt(`/dashboard/${EXPLICIT_PRIMARY_UUID}`);
    expect(await landed()).toHaveTextContent(`/dashboard/${EXPLICIT_PRIMARY_UUID}`);
    expect(isConfirmedNonprofitId(EXPLICIT_PRIMARY_UUID)).toBe(true);
  });
});
