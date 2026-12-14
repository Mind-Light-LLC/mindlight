import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { HelmetProvider } from 'react-helmet-async';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { buildPricingAndSolutionsRoutes } from './pricingAndSolutionsRoutes';
import { buildPublicAppRoutes } from './buildPublicAppRoutes';

// Each product area page and the h1 it opens with. Donors, Programs and
// Finances first shipped as components with no route, so their URLs served the
// 404 page; this renders every /product/<area> URL through the real route table.
const PRODUCT_PAGES: Array<[path: string, heading: string]> = [
  ['/product/grants', 'Every grant you are working, from first read to hearing back.'],
  ['/product/donors', 'One record per donor, with the whole relationship in it.'],
  ['/product/programs', 'Set up the programs you run and see who each one serves.'],
  ['/product/finances', 'See where your finances stand, and what is ready to report.'],
];

const renderAt = (path: string) =>
  render(
    <HelmetProvider>
      <MemoryRouter initialEntries={[path]}>
        <Suspense fallback={null}>
          <Routes>
            {buildPricingAndSolutionsRoutes().map((route) => (
              <Route key={route.path} path={route.path} element={route.element} />
            ))}
          </Routes>
        </Suspense>
      </MemoryRouter>
    </HelmetProvider>,
  );

// Parked marketing routes and their redirects were deleted on 2026-12-12.
describe('removed parked product routes', () => {
  const served = buildPublicAppRoutes();
  it.each(['/operating-system', '/ai-governance', '/press', '/agent-workforce', '/faq'])(
    '%s is no longer declared in the public route table',
    (path) => {
      expect(served.find((r) => r.path === path)).toBeUndefined();
    },
  );

  it('/pricing and /our-data still serve their pages', () => {
    for (const path of [
      '/pricing',
      '/our-data',
      '/meet-phil',
      '/why-trust-us',
      '/about',
      ...PRODUCT_PAGES.map(([page]) => page),
    ]) {
      expect(served.find((r) => r.path === path)).toBeDefined();
    }
  });
});

describe('product area page routes', () => {
  beforeEach(() => {
    // The pages animate unless the visitor prefers reduced motion; hold them still.
    const matchMedia = (media: string) => ({ matches: true, media, addEventListener: vi.fn() });
    Object.defineProperty(window, 'matchMedia', { configurable: true, value: matchMedia });
  });

  it.each(PRODUCT_PAGES)('%s renders its own page', async (path, heading) => {
    renderAt(path);
    const h1 = await screen.findByRole('heading', { level: 1 }, { timeout: 10_000 });
    expect(h1).toHaveTextContent(heading);
  });
});
