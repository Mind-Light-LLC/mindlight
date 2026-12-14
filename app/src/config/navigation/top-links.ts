/**
 * The public top bar. Trimmed on 2026-10-04 to Learn more, with Pricing back
 * beside it on 2026-10-05. On 2026-10-13 Product, Resources and Trust returned
 * beside those two. Try it (the sign-in pill) is rendered beside the bar by
 * NavAuthActions and the mobile drawer. Menu targets are unparked in
 * src/app/routes/parkedRoutes.tsx. The sitemap list in
 * scripts/tools/seo/publicRoutes.mjs still excludes them; that file is outside
 * this cell.
 */
export const NAV_TOP_LINKS = [
  { id: 'product', type: 'dropdown', label: 'Product' },
  { id: 'learn-more', type: 'link', label: 'Learn more', to: '/how-we-work' },
  { id: 'pricing', type: 'link', label: 'Pricing', to: '/pricing' },
  { id: 'resources', type: 'dropdown', label: 'Resources' },
  { id: 'trust', type: 'dropdown', label: 'Trust' },
];

/**
 * One entry in a nav dropdown, rendered by both the desktop popover
 * (NavDropdownPopover) and the mobile drawer (MobileNavMenu). Keep the two
 * renderers in sync when this shape grows.
 */
export interface NavDropdownChild {
  id: string;
  label: string;
  to: string;
  /**
   * Open in a new tab instead of navigating in place. Set only where leaving
   * the current page would cost the visitor their place, and remember it costs
   * them a tab: today that is the Giving Map alone, which is an app you go
   * exploring in rather than a page you read and come back from.
   */
  newTab?: boolean;
  /**
   * One plain-language line saying what the destination does. Rendered under
   * the label in the desktop popover and the mobile drawer. Describe shipped
   * capability only, conservatively, and never with an em dash.
   */
  description?: string;
  /**
   * Heading the child sits under. Consecutive children with the same group
   * render together under one caption; children without a group render
   * ungrouped after them.
   */
  group?: string;
  /**
   * Lead entry of its dropdown: the desktop popover draws it as a larger tile
   * above the list, and the mobile drawer gives its label the accent colour.
   * At most one per dropdown.
   */
  featured?: boolean;
}

/** Caption for the four workspace areas in the Product dropdown. */
const NAV_PRODUCT_WORKSPACE_GROUP = 'Workspace';

/**
 * Children for the Product dropdown (desktop popover + mobile drawer), keep in sync.
 *
 * Meet Phil leads as the featured tile. The four workspace areas follow,
 * named as the product's own left nav names them, each with one line on what it does today. Descriptions are held
 * to shipped capability (see src/features/{grants,donors,programs,financials}
 * and the SURFACES copy on the /operating-system page).
 *
 * Each area links to its own product page at /product/<area>
 * (src/components/marketing/product-pages, routed in
 * src/app/routes/pricingAndSolutionsRoutes.tsx). Before those pages were
 * routed every area linked to /operating-system, which describes all four side
 * by side but has no per-area anchors. The older /grant-orchestrator and
 * /donor-intelligence pages still exist, but their copy predates the current
 * product and has not been re-verified, so the nav does not send a visitor
 * there. Never link to a route or anchor that is not there.
 */
export const NAV_TOP_PRODUCT_CHILDREN: NavDropdownChild[] = [
  // /meet-phil is the Phil page (T443); until T443 lands the route redirects
  // to /agent-workforce, so the link never breaks.
  {
    id: 'meet-phil',
    label: 'Meet Phil',
    to: '/meet-phil',
    featured: true,
    description: 'Your colleague inside the workspace. He reads, drafts, and waits for your yes.',
  },
  {
    id: 'grants',
    label: 'Grants',
    to: '/product/grants',
    group: NAV_PRODUCT_WORKSPACE_GROUP,
    description:
      'Find funders that fit, track deadlines, and draft applications from your own records.',
  },
  {
    id: 'donors',
    label: 'Donors',
    to: '/product/donors',
    group: NAV_PRODUCT_WORKSPACE_GROUP,
    description: 'One record per donor with giving history, and thank-you notes in your own voice.',
  },
  {
    id: 'programs',
    label: 'Programs',
    to: '/product/programs',
    group: NAV_PRODUCT_WORKSPACE_GROUP,
    description: 'Set up the programs you run and see who each one serves.',
  },
  {
    id: 'finances',
    label: 'Finances',
    to: '/product/finances',
    group: NAV_PRODUCT_WORKSPACE_GROUP,
    description:
      'See where your finances stand, what needs a decision, and what is ready to report.',
  },
  // Giving Map: the live nonprofit map at /map (the app), not the /discovery-map marketing explainer.
  // newTab because the map is a place you explore, not a page you read: sending
  // the visitor there in place cost them whatever they were doing on the
  // marketing site, with only the back button to recover it.
  {
    id: 'giving-map',
    label: 'Giving Map',
    to: '/map',
    newTab: true,
    description: 'Explore nonprofits on a live map.',
  },
  // Product Roadmap deliberately NOT linked here: /product-roadmap now
  // redirects to /, and a public roadmap reads as a promise to a nonprofit
  // deciding whether to trust the product today.
];

export const NAV_TOP_USE_CASES_CHILDREN: NavDropdownChild[] = [
  { id: 'for-nonprofits', label: 'For Nonprofits', to: '/use-cases/nonprofits' },
  // 'for-funders' (/use-cases/funders) removed from the Use Cases dropdown for now
];

/**
 * Children for the Resources dropdown (desktop popover + mobile drawer), keep in sync.
 *
 * The Guide leads as the featured tile. Each line says what the page holds
 * today (checked 2026-10-08); the desktop popover pairs each item with a
 * wireframe of that page (src/components/ui/layout/navbar/previews/resourcesArt.tsx).
 */
export const NAV_TOP_RESOURCES_CHILDREN: NavDropdownChild[] = [
  {
    id: 'guide',
    label: 'Guide',
    to: '/guide',
    description: 'How Mind Light works, section by section.',
    featured: true,
  },
  {
    id: 'blog',
    label: 'Blog',
    to: '/resources/blog',
    description: 'Notes from the build, starting with how Phil answers.',
    group: 'Learn',
  },
  {
    id: 'changelog',
    label: 'Changelog',
    to: '/changelog',
    description: 'Every release, newest first.',
    group: 'Learn',
  },
  {
    id: 'support',
    label: 'Support',
    to: '/contact',
    description: 'Send the team a message.',
    group: 'Company',
  },
  {
    id: 'about',
    label: 'About',
    to: '/about',
    description: 'A letter from the founder and a short history of giving.',
    group: 'Company',
  },
  {
    id: 'brand-kit',
    label: 'Brand Kit',
    to: '/brand-identity',
    description: 'Logo, colors, type, and tone of voice.',
    group: 'Company',
  },
];

/**
 * Children for the Trust dropdown (desktop popover + mobile drawer), keep in sync.
 *
 * Why Trust Us leads. Descriptions repeat only what each page states; the
 * Security line keeps the "no audit yet" honesty of
 * src/components/marketing/security/securityClaims.ts.
 */
export const NAV_TOP_TRUST_CHILDREN: NavDropdownChild[] = [
  {
    id: 'why-trust-us',
    label: 'Why Trust Us',
    to: '/why-trust-us',
    description: 'The three ideas Mind Light is built on, with receipts.',
    featured: true,
  },
  {
    id: 'privacy',
    label: 'Privacy',
    to: '/privacy',
    description: 'What we do with your data, and how to export or delete it.',
    group: 'Policies',
  },
  {
    id: 'security',
    label: 'Security',
    to: '/security',
    description: 'How your records are protected, and what is not certified yet.',
    group: 'Policies',
  },
];

/** Lookup map for NAV_TOP_LINKS dropdown children. Keep in sync with NAV_TOP_LINKS. */
export const NAV_TOP_DROPDOWN_CHILDREN: Record<string, NavDropdownChild[]> = {
  product: NAV_TOP_PRODUCT_CHILDREN,
  'use-cases': NAV_TOP_USE_CASES_CHILDREN,
  resources: NAV_TOP_RESOURCES_CHILDREN,
  trust: NAV_TOP_TRUST_CHILDREN,
};
