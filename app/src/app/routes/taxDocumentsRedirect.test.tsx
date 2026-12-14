import type { ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { buildProtectedProductRoutes } from './protectedProductRoutes';

vi.mock('@/app/routes/lazyRoute', () => ({
  lazyRoute: () => () => <p>Legacy surface</p>,
  lazyNamedRoute: () => () => null,
}));
vi.mock('@/app/routes/guards', () => ({
  withProtectedRoute: (children: ReactNode) => (
    <section data-testid="protected">{children}</section>
  ),
  withDashboardAccess: (children: ReactNode) => <section>{children}</section>,
}));

function legacyRoute() {
  const route = buildProtectedProductRoutes().find(({ path }) => path === '/tax-documents');
  if (!route) throw new Error('The legacy receipt URL must remain registered as a redirect.');
  return route;
}

function Destination() {
  const { pathname, search } = useLocation();
  return <output>{pathname + search}</output>;
}

describe('retired tax documents route', () => {
  it('selects Finance Reporting instead of rendering the retired receipt surface', () => {
    const route = legacyRoute();
    render(
      <MemoryRouter initialEntries={['/tax-documents']}>
        <Routes>
          <Route path={route.path} element={route.element} />
          <Route path="/dashboard" element={<Destination />} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('/dashboard?tab=financials:tax');
    expect(screen.queryByText('Legacy surface')).not.toBeInTheDocument();
  });

  it('retains the existing authentication boundary', () => {
    expect(legacyRoute().element.props).toMatchObject({ 'data-testid': 'protected' });
  });
});
