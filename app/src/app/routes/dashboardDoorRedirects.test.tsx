import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation, useParams } from 'react-router';
import { UserProfileContext } from '@contexts/UserProfileContext';
import {
  markConfirmedNonprofitId,
  resetConfirmedNonprofitIdsForTests,
} from '@lib/dashboardPathFor';
import { buildDashboardAndAuthRoutes } from './dashboardAndAuthRoutes';
import { buildProtectedProductRoutes } from './protectedProductRoutes';

vi.mock('@/app/routes/lazyRoute', () => ({
  lazyRoute: () => () => <p>Legacy surface</p>,
  lazyNamedRoute: () => () => null,
}));
vi.mock('@/app/routes/guards', () => ({
  withProtectedRoute: (children: ReactNode) => (
    <section data-testid="protected">{children}</section>
  ),
  withDashboardAccess: (children: ReactNode) => (
    <section data-testid="dashboard-access">{children}</section>
  ),
}));
vi.mock('@features/auth', () => ({
  ProtectedRoute: ({ children }: { children: ReactNode }) => children,
}));
vi.mock('@api', () => ({
  isNonprofitPublicId: (value: unknown) =>
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value),
}));

const UUID = '6f1c2b3a-4d5e-4f60-8a9b-0c1d2e3f4a5b';

function routeFor(path: string) {
  const route = [...buildDashboardAndAuthRoutes(), ...buildProtectedProductRoutes()].find(
    (entry) => entry.path === path,
  );
  if (!route) throw new Error(`${path} must stay registered as a redirect into the one door.`);
  return route;
}

function Destination() {
  const { pathname, search, hash } = useLocation();
  const { id } = useParams<{ id?: string }>();
  return (
    <output>
      {pathname + search + hash}
      {id ? ` id=${id}` : ''}
    </output>
  );
}

function renderAt(path: string, entry: string, profile: Record<string, unknown> | null = null) {
  const route = routeFor(path);
  render(
    <UserProfileContext.Provider
      value={{
        profile,
        profileLoading: false,
        fetchProfile: async () => profile,
        clearProfile: () => {},
      }}
    >
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path={route.path} element={route.element} />
          <Route path="/dashboard" element={<Destination />} />
          <Route path="/dashboard/:id" element={<Destination />} />
        </Routes>
      </MemoryRouter>
    </UserProfileContext.Provider>,
  );
}

describe('duplicate dashboard doors fold into /dashboard', () => {
  it('sends /dashboard-v2 to the bare door, keeping query and fragment', () => {
    renderAt('/dashboard-v2', '/dashboard-v2?tab=grants#drafts');
    expect(screen.getByRole('status')).toHaveTextContent('/dashboard?tab=grants#drafts');
    expect(screen.queryByText('Legacy surface')).not.toBeInTheDocument();
  });

  it('sends /manage/:id to /dashboard/:id, keeping the id, query and fragment', () => {
    renderAt('/manage/:id', '/manage/org-a?tab=donors#top');
    expect(screen.getByRole('status')).toHaveTextContent(
      '/dashboard/org-a?tab=donors#top id=org-a',
    );
  });

  it('redirects cleanly with no query string', () => {
    renderAt('/manage/:id', '/manage/org-a');
    expect(screen.getByRole('status')).toHaveTextContent('/dashboard/org-a id=org-a');
  });
});

describe('the one door /dashboard/:id', () => {
  beforeEach(() => {
    resetConfirmedNonprofitIdsForTests();
  });

  it('opens the workspace behind the membership guard for a legacy text id', () => {
    renderAt('/dashboard/:id', '/dashboard/org-a');
    expect(screen.getByTestId('dashboard-access')).toHaveTextContent('Legacy surface');
  });

  it('hands an unconfirmed non-member uuid alias to DashboardRedirect instead of the guard', () => {
    renderAt('/dashboard/:id', `/dashboard/${UUID}`);
    // The lazy DashboardRedirect is the mocked lazy surface, rendered without the guard.
    expect(screen.getByText('Legacy surface')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-access')).not.toBeInTheDocument();
  });

  it('opens the workspace behind the membership guard for a confirmed uuid primary key', () => {
    markConfirmedNonprofitId(UUID);
    renderAt('/dashboard/:id', `/dashboard/${UUID}`);
    expect(screen.getByTestId('dashboard-access')).toHaveTextContent('Legacy surface');
  });

  it('opens the workspace behind the membership guard for a uuid primary key in active memberships', () => {
    const memberUuid = 'aa8145c3-81e8-4457-b148-d1b5ca55a65e';
    renderAt('/dashboard/:id', `/dashboard/${memberUuid}`, {
      user_type: 'platform_admin',
      workspaceAccess: {
        accessState: 'platform_admin',
        identityType: 'platform_admin',
        memberships: [{ nonprofitId: memberUuid, nonprofitName: 'All Peoples Community Center' }],
      },
    });
    expect(screen.getByTestId('dashboard-access')).toHaveTextContent('Legacy surface');
  });
});

describe('retired pages fold into their workspace tab', () => {
  it.each([
    ['/my-work', '/dashboard?tab=home'],
    ['/impact-portfolio', '/dashboard?tab=programs'],
    ['/tax-documents', '/dashboard?tab=financials:tax'],
  ])('%s redirects to %s', (path, destination) => {
    renderAt(path, path);
    expect(screen.getByRole('status')).toHaveTextContent(destination);
    expect(screen.queryByText('Legacy surface')).not.toBeInTheDocument();
  });

  it('keeps other query parameters and the fragment beside the tab', () => {
    renderAt('/my-work', '/my-work?view=recent#assigned');
    expect(screen.getByRole('status')).toHaveTextContent(
      '/dashboard?view=recent&tab=home#assigned',
    );
  });

  it('keeps the authentication boundary on every folded page', () => {
    for (const path of ['/my-work', '/impact-portfolio']) {
      expect(routeFor(path).element.props).toMatchObject({ 'data-testid': 'protected' });
    }
  });

  it('strips ?legacy=1 and redirects cleanly into the workspace tab', () => {
    renderAt('/my-work', '/my-work?legacy=1');
    expect(screen.getByRole('status')).toHaveTextContent('/dashboard?tab=home');
    expect(screen.queryByText('Legacy surface')).not.toBeInTheDocument();
  });
});

describe('standalone /billing route', () => {
  it('stays wrapped in ProtectedRoute and mounts BillingPage directly without redirecting', () => {
    expect(routeFor('/billing').element.props).toMatchObject({ 'data-testid': 'protected' });
    renderAt('/billing', '/billing?checkout=success#invoices');
    expect(screen.getByTestId('protected')).toHaveTextContent('Legacy surface');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
