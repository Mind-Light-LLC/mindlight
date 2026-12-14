/**
 * Short headline phrases for the scroll-scrubbed capabilities column on the homepage.
 * Kept in sync with product areas (nonprofit modules, donor value, platform positioning).
 */
export const homepageCapabilitiesPhrases: string[] = [
  'Grant discovery & proposal writing',
  'Real-time donations & fundraising goals',
  'Stripe payouts & banking visibility',
  'Events, galleries, & coordination',
  'Phil AI on every dashboard tab',
  'Donor CRM & giving history',
  'Impact metrics & board-ready views',
  'Campaigns & appeals',
  'Team roles & permissions',
  'Verified nonprofit profiles',
  'Zero platform fees for donors',
  'A single home for mission & money',
];

/** Min height of the scroll-scrub section (vh). Keep Navbar homepage zones in sync. */
export const HOMEPAGE_SCROLL_CAPABILITIES_MIN_VH = Math.min(
  320,
  Math.max(homepageCapabilitiesPhrases.length * 22 + 100, 200),
);
