import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import DashboardAccessRoute from './DashboardAccessRoute';

type MockProfile = {
  id?: string;
  user_type: string;
  nonprofit_id: string | null;
};

const state = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  authLoading: false,
  profile: null as MockProfile | null,
  profileLoading: false,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: state.user, loading: state.authLoading }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profile: state.profile, profileLoading: state.profileLoading }),
}));

function Destination() {
  const location = useLocation();
  return <div data-testid="redirect-destination">{location.pathname + location.search}</div>;
}

function renderProtected(path = '/dashboard/org-1') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route
          path="/dashboard/:id"
          element={
            <DashboardAccessRoute>
              <div data-testid="workspace-child">Workspace ready</div>
            </DashboardAccessRoute>
          }
        />
        <Route path="*" element={<Destination />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('DashboardAccessRoute', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    state.user = { id: 'user-1' };
    state.authLoading = false;
    state.profile = { id: 'user-1', user_type: 'nonprofit_admin', nonprofit_id: 'org-1' };
    state.profileLoading = false;
  });

  it('renders dashboard-access-loading while authLoading is true', () => {
    state.authLoading = true;
    renderProtected();

    const loader = screen.getByTestId('dashboard-access-loading');
    expect(loader).toBeVisible();
    expect(loader).toHaveAttribute('aria-busy', 'true');
    expect(loader).toHaveTextContent('Opening your workspace...');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('workspace-child')).not.toBeInTheDocument();
  });

  it('renders dashboard-access-loading during initial profileLoading when profile is null', () => {
    state.profile = null;
    state.profileLoading = true;
    renderProtected();

    const loader = screen.getByTestId('dashboard-access-loading');
    expect(loader).toBeVisible();
    expect(loader).toHaveAttribute('aria-busy', 'true');
    expect(loader).toHaveTextContent('Opening your workspace...');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('keeps children mounted without blanking during background profileLoading when profile already exists', () => {
    state.profileLoading = true;
    renderProtected('/dashboard/org-1');

    expect(screen.getByTestId('workspace-child')).toHaveTextContent('Workspace ready');
    expect(screen.queryByTestId('dashboard-access-loading')).not.toBeInTheDocument();
  });

  it('renders children when dashboard access resolves to allow', () => {
    renderProtected('/dashboard/org-1');

    expect(screen.getByTestId('workspace-child')).toHaveTextContent('Workspace ready');
  });

  it('navigates to redirectTo when dashboard access resolves to redirect', () => {
    state.profile = { id: 'user-1', user_type: 'donor', nonprofit_id: null };
    renderProtected('/dashboard/org-1');

    expect(screen.getByTestId('redirect-destination')).toHaveTextContent('/no-workspace');
    expect(screen.queryByTestId('workspace-child')).not.toBeInTheDocument();
  });
});
