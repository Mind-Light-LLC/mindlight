import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import RequireDonorContext from './RequireDonorContext';

const h = vi.hoisted(() => ({
  user: { id: 'user-1' } as { id: string } | null,
  loading: false,
  profileLoading: false,
  donor: { status: 'donor', redirectPath: '/map' } as {
    status: 'loading' | 'donor' | 'none';
    redirectPath: string;
  },
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: h.user, loading: h.loading }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profileLoading: h.profileLoading }),
}));

vi.mock('./hooks/useDonorContext', () => ({
  useDonorContext: () => h.donor,
}));

const renderGuard = () =>
  render(
    <MemoryRouter initialEntries={['/giving']}>
      <Routes>
        <Route
          path="/giving"
          element={
            <RequireDonorContext>
              <div>donor workspace content</div>
            </RequireDonorContext>
          }
        />
        <Route path="/login" element={<div>login page</div>} />
        <Route path="/map" element={<div>map page</div>} />
        <Route path="/dashboard/:id" element={<div>dashboard page</div>} />
      </Routes>
    </MemoryRouter>,
  );

describe('RequireDonorContext', () => {
  beforeEach(() => {
    h.user = { id: 'user-1' };
    h.loading = false;
    h.profileLoading = false;
    h.donor = { status: 'donor', redirectPath: '/map' };
  });

  it('renders children for donor context', () => {
    renderGuard();
    expect(screen.getByText('donor workspace content')).toBeInTheDocument();
  });

  it('redirects signed-out visitors to login', () => {
    h.user = null;
    renderGuard();
    expect(screen.getByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('donor workspace content')).not.toBeInTheDocument();
  });

  it('redirects workspace members without donor context to their dashboard', () => {
    h.donor = { status: 'none', redirectPath: '/dashboard/np-9' };
    renderGuard();
    expect(screen.getByText('dashboard page')).toBeInTheDocument();
  });

  it('redirects no-workspace non-donors to the map', () => {
    h.donor = { status: 'none', redirectPath: '/map' };
    renderGuard();
    expect(screen.getByText('map page')).toBeInTheDocument();
  });

  it('shows the verifying screen, not children, while resolving', () => {
    h.donor = { status: 'loading', redirectPath: '/map' };
    renderGuard();
    expect(screen.getByText('Verifying Access...')).toBeInTheDocument();
    expect(screen.queryByText('donor workspace content')).not.toBeInTheDocument();
  });

  it('shows the verifying screen while auth itself is loading', () => {
    h.loading = true;
    h.user = null;
    renderGuard();
    expect(screen.getByText('Verifying Access...')).toBeInTheDocument();
    expect(screen.queryByText('login page')).not.toBeInTheDocument();
  });
});
