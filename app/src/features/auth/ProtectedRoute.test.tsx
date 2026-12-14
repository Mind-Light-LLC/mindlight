import React from 'react';
import { describe, expect, it, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import ProtectedRoute from './ProtectedRoute';

const mocks = vi.hoisted(() => ({
  auth: {
    user: null as { id: string; email?: string } | null,
    profile: null as { user_type?: string } | null,
    loading: false,
    userType: 'donor',
  },
  profileLoading: false,
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({ profileLoading: mocks.profileLoading }),
}));

function renderRoute(props: { requiredRole?: string; requiredDomain?: string } = {}) {
  return render(
    <MemoryRouter initialEntries={['/protected']}>
      <Routes>
        <Route path="/login" element={<div data-testid="login-page">Login</div>} />
        <Route path="/" element={<div data-testid="home-page">Home</div>} />
        <Route
          path="/protected"
          element={
            <ProtectedRoute {...props}>
              <div data-testid="secret-content">Allowed</div>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('ProtectedRoute', () => {
  beforeEach(() => {
    mocks.auth = {
      user: { id: 'user-1', email: 'staff@mindlight.studio' },
      profile: { user_type: 'nonprofit_admin' },
      loading: false,
      userType: 'nonprofit_admin',
    };
    mocks.profileLoading = false;
  });

  it('shows a verifying screen while auth is loading', () => {
    mocks.auth.loading = true;
    renderRoute();
    expect(screen.getByText('Verifying Access...')).toBeInTheDocument();
  });

  it('redirects unauthenticated users to /login', () => {
    mocks.auth.user = null;
    renderRoute();
    expect(screen.getByTestId('login-page')).toBeInTheDocument();
  });

  it('waits while profileLoading is true for role-gated routes', () => {
    mocks.profileLoading = true;
    renderRoute({ requiredRole: 'platform_admin' });
    expect(screen.getByText('Verifying Access...')).toBeInTheDocument();
  });

  it('allows platform_admin to access any requiredRole', () => {
    mocks.auth.profile = { user_type: 'platform_admin' };
    mocks.auth.userType = 'platform_admin';
    renderRoute({ requiredRole: 'nonprofit_admin' });
    expect(screen.getByTestId('secret-content')).toBeInTheDocument();
  });

  it('falls back to canonical userType when profile.user_type is absent', () => {
    mocks.auth.profile = null;
    mocks.auth.userType = 'donor';
    renderRoute({ requiredRole: 'donor' });
    expect(screen.getByTestId('secret-content')).toBeInTheDocument();
  });

  it('normalizes legacy admin requiredRole to platform_admin and denies non-admins', () => {
    mocks.auth.profile = { user_type: 'donor' };
    mocks.auth.userType = 'donor';
    renderRoute({ requiredRole: 'admin' });
    expect(screen.getByTestId('home-page')).toBeInTheDocument();
  });

  it('enforces requiredDomain against user.email', () => {
    renderRoute({ requiredDomain: '@mindlight.studio' });
    expect(screen.getByTestId('secret-content')).toBeInTheDocument();
  });

  it('redirects to / when user email does not match requiredDomain', () => {
    mocks.auth.user = { id: 'user-2', email: 'external@example.org' };
    renderRoute({ requiredDomain: '@mindlight.studio' });
    expect(screen.getByTestId('home-page')).toBeInTheDocument();
  });
});
