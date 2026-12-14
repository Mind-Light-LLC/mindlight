import { describe, it, expect } from 'vitest';
import { buildPublicAppRoutes } from './buildPublicAppRoutes';
import { PUBLIC_ROUTES } from '../../../scripts/tools/seo/publicRoutes.mjs';

/**
 * Closes the third leg of the SEO contract.
 *
 * `seoRoutes.sync.test.ts` already pins SEO_CONFIG against publicRoutes.mjs, but
 * nothing checked either of them against the router that actually serves the
 * URLs. That is the gap T001 was opened against: a sitemap entry whose route is
 * gone, or was turned into a redirect, is a URL we hand Google that dead-ends
 * for every visitor who follows it, and no gate would have said a word.
 *
 * The failure mode is specifically a *silent* one. It happened once already,
 * when VITE_SIMPLIFIED_LANDING_FLOW made `/map` redirect to `/` while `/map`
 * stayed in the sitemap at `changefreq: daily`.
 */
describe('sitemap routes resolve against the real router', () => {
  const routes = buildPublicAppRoutes();
  const declaredPaths = new Set(routes.map((r) => r.path));

  it('every sitemap path is a declared route', () => {
    const missing = PUBLIC_ROUTES.map((r) => r.path).filter((path) => !declaredPaths.has(path));

    expect(
      missing,
      `publicRoutes.mjs lists paths with no route in src/app/routes/*: ${missing.join(', ')}`,
    ).toEqual([]);
  });

  it('no sitemap path is served by a bare redirect', () => {
    // A <Navigate> element means the crawled URL is not the URL that renders,
    // which wastes the crawl and splits ranking signal across two addresses.
    const redirects = PUBLIC_ROUTES.map((r) => r.path).filter((path) => {
      const route = routes.find((r) => r.path === path);
      const element = route?.element as { type?: { name?: string } } | undefined;
      // NavigateKeepingSearch is how parked pages redirect (parkedRoutes.tsx).
      return ['Navigate', 'NavigateKeepingSearch'].includes(element?.type?.name ?? '');
    });

    expect(redirects, `Sitemap paths that only redirect: ${redirects.join(', ')}`).toEqual([]);
  });

  it('the public directory surfaces the sitemap depends on exist', () => {
    // /map is the "Explore the network" destination (waitlist success state) and
    // carries changefreq: daily. /nonprofit/:id is the one crawlable per-org
    // page and the target of every URL nonprofitSitemap.mjs emits. If either
    // stops being a real route, the directory half of the sitemap is fiction.
    expect(declaredPaths.has('/map')).toBe(true);
    expect(declaredPaths.has('/nonprofit/:id')).toBe(true);
  });
});
