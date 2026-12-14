import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { buildDashboardAndAuthRoutes } from './dashboardAndAuthRoutes';

vi.mock('@/app/routes/lazyRoute', () => ({
  lazyRoute: () => () => <p>Lazy surface</p>,
  lazyNamedRoute: () => () => null,
}));
vi.mock('@/app/routes/guards', () => ({
  withProtectedRoute: (children: ReactNode) => children,
  withDashboardAccess: (children: ReactNode) => children,
}));

describe('buildDashboardAndAuthRoutes', () => {
  it('registers /dashboard, /dashboard/:id, /manage/:id, /dashboard-v2, and auth routes', () => {
    const routes = buildDashboardAndAuthRoutes();
    const paths = routes.map((route) => route.path);
    expect(paths).toContain('/dashboard');
    expect(paths).toContain('/dashboard/:id');
    expect(paths).toContain('/manage/:id');
    expect(paths).toContain('/dashboard-v2');
    expect(paths).toContain('/login');
    expect(paths).toContain('/create-account');
    expect(paths).toContain('/onboarding');
  });
});
