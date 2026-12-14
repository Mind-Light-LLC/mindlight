import { describe, it, expect } from 'vitest';
import SEO_CONFIG from './seo';
import { PUBLIC_ROUTES, SITEMAP_EXCLUDED_PATHS } from '../../scripts/tools/seo/publicRoutes.mjs';

/**
 * Guards the single-source-of-truth contract between:
 *   - src/config/seo.tsx (SEO_CONFIG)         → runtime per-route meta/JSON-LD
 *   - scripts/tools/seo/publicRoutes.mjs       → sitemap + prerender route list
 *
 * If someone adds an indexable route to one but not the other, CI fails here
 * instead of shipping a stale sitemap or an un-prerendered page.
 */
describe('SEO route sources stay in sync', () => {
  const sitemapPaths = new Set(PUBLIC_ROUTES.map((r) => r.path));

  it('every indexable SEO_CONFIG route is in the sitemap/prerender list', () => {
    const missing = Object.entries(SEO_CONFIG)
      .filter(([, cfg]) => !cfg.noindex)
      .map(([path]) => path)
      .filter((path) => !SITEMAP_EXCLUDED_PATHS.has(path))
      .filter((path) => !sitemapPaths.has(path));

    expect(
      missing,
      `Indexable routes missing from publicRoutes.mjs: ${missing.join(', ')}`,
    ).toEqual([]);
  });

  it('no sitemap route points at a noindex SEO_CONFIG entry', () => {
    const noindexed = PUBLIC_ROUTES.map((r) => r.path).filter(
      (path) => SEO_CONFIG[path as keyof typeof SEO_CONFIG]?.noindex,
    );

    expect(noindexed, `Sitemap includes noindex routes: ${noindexed.join(', ')}`).toEqual([]);
  });

  it('sitemap priorities are within range and paths are absolute', () => {
    for (const r of PUBLIC_ROUTES) {
      expect(r.path.startsWith('/'), `path must start with /: ${r.path}`).toBe(true);
      expect(r.priority).toBeGreaterThanOrEqual(0);
      expect(r.priority).toBeLessThanOrEqual(1);
    }
  });
});
