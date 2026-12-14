/**
 * ROUTE_THEMES — data-driven navbar theming.
 *
 * Each public route declares which navbar palette it needs:
 *   'default' → dark bg, white text  (for dark-background pages)
 *   'vellum'  → cream bg, black text (for light-background pages)
 *   'gold'    → gold bg, black text  (special; mostly non-home routes)
 *
 * Routes not listed here fall through to 'default'. When you add a marketing page,
 * set its background in the page component and add the matching entry here so the
 * fixed navbar stays legible.
 *
 * The homepage ('/') uses scroll-synced zones in Navbar.tsx — if you add/remove/reorder
 * full-height sections in Homepage.tsx, update those zones and clip-path bands to match.
 *
 * Optional future hardening: a small React context or data-nav-theme on the main
 * wrapper lets each layout own its theme instead of duplicating path lists.
 */
export const ROUTE_THEMES = {
  // Marketing + dropdown landing pages all share the vellum (cream/white) nav
  // theme so the page background matches the navbar and the dark->light
  // navbar transition does not flash when navigating in from the homepage.
  '/trust': 'vellum',
  '/contact': 'vellum',
  '/pricing': 'vellum',
  '/billing': 'vellum',
  '/request-demo': 'vellum',
  '/meet-phil': 'vellum',
  '/product/grants': 'vellum',
  '/product/donors': 'vellum',
  '/product/programs': 'vellum',
  '/product/finances': 'vellum',
  '/why-trust-us': 'vellum',
  '/faq': 'vellum',
  '/terms': 'vellum',
  '/privacy': 'vellum',
  '/privacy-policy': 'vellum',
  '/disclaimer': 'vellum',
  '/guide': 'vellum',
  '/changelog': 'vellum',
  '/security': 'vellum',
  '/about': 'vellum',
  '/brand-identity': 'vellum',
  '/design-system': 'vellum',
  '/press': 'vellum',
  // Product dropdown destinations
  '/operating-system': 'vellum',
  '/impact-crm': 'vellum',
  '/use-cases/nonprofits': 'vellum',
  '/use-cases/funders': 'vellum',
  // Solutions/feature marketing pages (each linked from the Resources/Product
  // dropdowns or referenced by NAV_DROPDOWNS items)
  '/our-data': 'vellum',
  '/campaign-manager': 'vellum',
  '/integrations': 'vellum',
  '/operations-management': 'vellum',
  '/ai-governance': 'vellum',
  '/donor-intelligence': 'vellum',
  '/grant-orchestrator': 'vellum',
  // Mind Light Films: /work and /how-we-work are deliberately dark stages, but
  // the collaboration page is paper, so the navbar has to come with it.
  '/work-with-us': 'vellum',

  // Intentionally NOT vellum — these are immersive dark experiences where the
  // dark navbar is part of the design (3D globe, lighthouse demo):
  //   '/'                  -> uses scroll-synced zones in Navbar.tsx
  //   '/map' / '/discovery-map' -> dark globe canvas, dark nav is correct
  //   '/lighthouse'        -> dark demo surface

  // NOT listed here despite being vellum: '/resources/blog' and every
  // '/resources/blog/:slug' post. This is a plain object lookup and can't
  // express the dynamic slug route, so the blog is special-cased by path
  // prefix directly in Navbar.tsx's resolveRouteTheme instead.
};
