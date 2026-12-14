import type { FooterItem } from './types';

// Trimmed on 2026-10-04 with the public site: the footer offers the same two
// calls to action as the top bar (Learn more, Try it), the places a visitor can
// still go, and the legal pages. Parked pages (src/app/routes/parkedRoutes.tsx)
// are not linked; the film pages and /our-data still serve by direct link but
// are out of every nav. Footer items are intentionally left ungated (no
// requiredCapability) so the footer stays stable for every visitor.
export const FOOTER_COLUMNS = [
  {
    title: 'Mind Light',
    items: [
      { label: 'Learn more', to: '/how-we-work' },
      { label: 'Try it', to: '/login', accent: true },
    ],
  },
  {
    title: 'Explore',
    items: [
      { label: 'Giving Map', to: '/map' },
      { label: 'Pricing', to: '/pricing' },
      // The column a visitor scans during an outage; a status link nobody can
      // find is the same as not having one.
      { label: 'Status', to: '/status' },
      { label: 'Contact', href: 'mailto:hello@mindlight.studio' },
    ],
  },
  {
    title: 'Legal',
    items: [
      // The binding documents link by their own names. /privacy is the plain
      // language overview and lives under the Trust menu.
      { label: 'Terms of Service', to: '/terms' },
      { label: 'Privacy Policy', to: '/privacy-policy' },
      { label: 'Security', to: '/security' },
      { label: 'Disclaimer', to: '/disclaimer' },
      { label: 'Text messages', to: '/sms' },
    ],
  },
];

export const getPermittedFooter = (userCapabilities: string[] = [], isAdmin = false) => {
  if (isAdmin || !userCapabilities || userCapabilities.length === 0) return FOOTER_COLUMNS;

  return FOOTER_COLUMNS.map((column) => {
    return {
      ...column,
      items: column.items.filter((item: FooterItem) => {
        if (!item.requiredCapability) return true;
        return userCapabilities.includes(item.requiredCapability);
      }),
    };
  }).filter((column) => column.items.length > 0);
};
