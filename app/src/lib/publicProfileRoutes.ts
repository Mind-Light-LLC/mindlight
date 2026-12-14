/**
 * Public profile URL helpers, in the shared lib since 2026-09-02 (D1.8c).
 *
 * They were exported from the public map feature, and two workspace bodies
 * reached them through that barrel: Team (via the volunteers promote tab, for
 * `slugifyOrgName`) and Verification (via the Trust page, for
 * `buildNonprofitProfileUrl`). Each of those imports pulled the whole public
 * map chunk and, behind it, Mapbox (109 KB plus 484 KB gzipped) onto every
 * dashboard load that mounted them. Pure string helpers have no business
 * carrying a globe. The feature file re-exports these so its own callers are
 * unchanged.
 *
 * Shared URL helpers for an organization's public profile.
 *
 * There are two different URLs for one organization, and picking the wrong one
 * is the defect T001 was opened against. Use them by audience:
 *
 * - `buildNonprofitProfileUrl` -> `/nonprofit/<id-or-slug>`. The CANONICAL public
 *   address. It is a real route (`homeMapWorkRoutes`), it renders a standalone
 *   page with a per-org <title>, description, OG image and NGO JSON-LD
 *   (`NonprofitProfilePage`), and it is the URL the sitemap generator emits for
 *   every published org (`scripts/tools/seo/nonprofitSitemap.mjs`). Use it for
 *   anything a stranger or a crawler receives: share links, links from other
 *   public pages, canonical tags.
 *
 * - `buildMapProfileUrl` -> `/map?profile=<id>`. An IN-MAP deep link only. It
 *   opens the profile sheet over the globe without leaving the map
 *   (`DiscoveryMapShell` reads `DISCOVERY_PROFILE_QUERY_KEY`). It carries the
 *   map's own generic meta, so a social unfurl or a search result for this URL
 *   says nothing about the organization. Never hand it to a crawler or a
 *   share sheet.
 */
export const DISCOVERY_PROFILE_QUERY_KEY = 'profile';

/** In-map deep link. Opens the sheet over the globe. Not crawlable. */
export function buildMapProfileUrl(profileId: string): string {
  return `/map?${DISCOVERY_PROFILE_QUERY_KEY}=${encodeURIComponent(profileId)}`;
}

/**
 * Canonical, crawlable public profile URL. Accepts a nonprofit id or a name
 * slug; `resolveNonprofitRouteId` resolves either.
 */
export function buildNonprofitProfileUrl(idOrSlug: string): string {
  return `/nonprofit/${encodeURIComponent(idOrSlug)}`;
}

export function slugifyOrgName(name: string | null | undefined): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}
