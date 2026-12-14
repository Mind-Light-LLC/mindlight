import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrincipalMembership, StakeholderPrincipal } from '@api/domains/stakeholderPrincipals';
import { useStakeholderPrincipal } from '@contexts/StakeholderPrincipalContext';

const authState = vi.hoisted(() => ({
  user: { id: 'u-corp-1', email: 'csr@pacificlabs.com' } as { id: string; email?: string } | null,
  loading: false,
}));

const profileState = vi.hoisted(() => ({
  profile: {
    id: 'u-corp-1',
    user_type: 'donor',
    nonprofit_id: null,
  } as Record<string, unknown> | null,
  profileLoading: false,
}));

const principalApiMocks = vi.hoisted(() => ({
  listMyPrincipalMemberships: vi.fn(),
  listBilateralGrantsForPrincipal: vi.fn(),
  switchDefaultPrincipalMembership: vi.fn(),
}));

vi.mock('@contexts/AuthContext', () => ({
  useAuth: () => ({ user: authState.user, loading: authState.loading }),
}));

vi.mock('@contexts/UserProfileContext', () => ({
  useProfile: () => ({
    profile: profileState.profile,
    profileLoading: profileState.profileLoading,
  }),
}));

vi.mock('@api/domains/stakeholderPrincipals', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@api/domains/stakeholderPrincipals')>()),
  ...principalApiMocks,
}));

vi.mock('@/app/routes/lazyRoute', () => ({
  lazyRoute: (loader: () => Promise<unknown>) => {
    const src = loader.toString();
    if (src.includes('DashboardRedirect')) {
      return function MockDashboardRedirect() {
        return <div data-testid="mock-dashboard-redirect">DashboardRedirect</div>;
      };
    }
    return function MockDashboardSurface() {
      const sp = useStakeholderPrincipal();
      return (
        <div data-testid="mock-nonprofit-dashboard-v2">
          {`DashboardV2:${sp.principalKind ?? 'legacy'}:${sp.workspaceScopeId ?? 'none'}`}
        </div>
      );
    };
  },
  lazyNamedRoute: () => () => null,
}));

import { DashboardDoor } from './dashboardDoor';
import { withDashboardAccess } from './guards';

function RedirectCatchAll() {
  const loc = useLocation();
  return <div data-testid="redirected-to">{`${loc.pathname}${loc.search}`}</div>;
}

function makeCorporateMembership(id = 'd290f1ee-6c54-4b01-90e6-d701748f0851'): PrincipalMembership {
  const p: StakeholderPrincipal = {
    id,
    principalKind: 'corporate',
    displayName: 'Pacific Labs Impact',
    slug: 'pacific-labs-impact',
    linkedNonprofitId: null,
    ein: null,
    domain: 'pacificlabs.com',
    metadata: {},
    createdBy: 'u-corp-1',
    createdAt: '',
    updatedAt: '',
  };
  return {
    id: 'mem-corp-1',
    principalId: p.id,
    userId: 'u-corp-1',
    roleTier: 'owner',
    title: 'CSR Lead',
    isDefault: true,
    status: 'active',
    createdAt: '',
    principal: p,
  };
}

describe('DashboardDoor and withDashboardAccess stakeholder route guards', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    authState.user = { id: 'u-corp-1', email: 'csr@pacificlabs.com' };
    authState.loading = false;
    profileState.profile = { id: 'u-corp-1', user_type: 'donor', nonprofit_id: null };
    profileState.profileLoading = false;
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValue({ data: [], error: null });
    principalApiMocks.listBilateralGrantsForPrincipal.mockResolvedValue({ data: [], error: null });
  });

  it('allows an authenticated stakeholder principal on bare /dashboard directly into NonprofitDashboardV2', async () => {
    const membership = makeCorporateMembership();
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValueOnce({
      data: [membership],
      error: null,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <Routes>
          <Route path="/dashboard" element={<DashboardDoor />} />
          <Route path="*" element={<RedirectCatchAll />} />
        </Routes>
      </MemoryRouter>,
    );

    const surface = await screen.findByTestId('mock-nonprofit-dashboard-v2');
    expect(surface).toHaveTextContent('DashboardV2:corporate:d290f1ee-6c54-4b01-90e6-d701748f0851');
    expect(screen.queryByTestId('mock-dashboard-redirect')).toBeNull();
    expect(screen.queryByTestId('redirected-to')).toBeNull();
  });

  it('allows an authenticated stakeholder principal on /dashboard/:principalUuid without bouncing through DashboardRedirect', async () => {
    const uuid = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValueOnce({
      data: [makeCorporateMembership(uuid)],
      error: null,
    });

    render(
      <MemoryRouter initialEntries={[`/dashboard/${uuid}`]}>
        <Routes>
          <Route path="/dashboard/:id" element={<DashboardDoor />} />
          <Route path="*" element={<RedirectCatchAll />} />
        </Routes>
      </MemoryRouter>,
    );

    const surface = await screen.findByTestId('mock-nonprofit-dashboard-v2');
    expect(surface).toHaveTextContent(`DashboardV2:corporate:${uuid}`);
  });

  it('redirects a legacy donor with no principal membership to /no-workspace via withDashboardAccess', async () => {
    principalApiMocks.listMyPrincipalMemberships.mockResolvedValueOnce({
      data: [],
      error: null,
    });

    render(
      <MemoryRouter initialEntries={['/dashboard/org-1']}>
        <Routes>
          <Route
            path="/dashboard/:id"
            element={withDashboardAccess(<div data-testid="protected-ws">Protected</div>)}
          />
          <Route path="*" element={<RedirectCatchAll />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('redirected-to')).toHaveTextContent('/no-workspace');
    });
  });

  it('redirects an unauthenticated visitor to /login without querying principal memberships', () => {
    authState.user = null;
    profileState.profile = null;

    render(
      <MemoryRouter initialEntries={['/dashboard/org-1']}>
        <Routes>
          <Route
            path="/dashboard/:id"
            element={withDashboardAccess(<div data-testid="protected-ws">Protected</div>)}
          />
          <Route path="*" element={<RedirectCatchAll />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByTestId('redirected-to')).toHaveTextContent('/login');
    expect(principalApiMocks.listMyPrincipalMemberships).not.toHaveBeenCalled();
  });
});
