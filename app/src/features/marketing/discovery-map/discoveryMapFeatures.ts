export type DiscoveryMapFeature = {
  icon: string;
  title: string;
  description: string;
};

export const DISCOVERY_MAP_FEATURES: DiscoveryMapFeature[] = [
  {
    icon: '🌍',
    title: 'Geospatial discovery',
    description:
      'Explore verified nonprofits on a live map. Pan, zoom, and filter by cause — the same surface donors use on mindlight.studio/map.',
  },
  {
    icon: '🔍',
    title: 'One search surface',
    description:
      'Keyword filters for causes and organizations. Ask Phil when your query is a question, not a filter.',
  },
  {
    icon: '📊',
    title: 'Org profiles on click',
    description:
      'Every pin opens a profile with programs, financial signals, and impact context — not just a dot on a map.',
  },
  {
    icon: '🎯',
    title: 'Cause-colored markers',
    description:
      'Ring colors follow the discovery category catalog so you can read the landscape at a glance.',
  },
  {
    icon: '🤝',
    title: 'Donor-ready sign in',
    description:
      'Community auth from the map chrome lets supporters save orgs and follow the causes they care about.',
  },
  {
    icon: '📅',
    title: 'Events and experiences',
    description:
      'Toggle between nonprofits and events to find galas, volunteer shifts, and community gatherings nearby.',
  },
];

/** Hero nonprofit — real logo (18th Street Arts Center, curated registry). */
export const DISCOVERY_MAP_HERO_MARKER = {
  name: '18th Street Arts Center',
  initials: '18',
  logoUrl: 'https://18thstreet.org/wp-content/uploads/2016/02/18th-Street-Arts-Center-small.png',
  color: '#B48EAD',
  left: '44%',
  top: '46%',
  label: '18th Street Arts Center — click to zoom out',
} as const;

export type DiscoveryMapSecondaryMarker = {
  id: string;
  name: string;
  initials: string;
  color: string;
  left: string;
  top: string;
  logoUrl?: string;
};

/** Secondary pins revealed after the hero zoom-out (percent positions on the map frame). */
export const DISCOVERY_MAP_SECONDARY_MARKERS: DiscoveryMapSecondaryMarker[] = [
  {
    id: 'apch',
    name: 'A Place Called Home',
    initials: 'AP',
    logoUrl: 'https://apch.org/wp-content/uploads/2024/12/A-Place-Called-Home-Logo.png',
    color: '#E06C75',
    left: '28%',
    top: '52%',
  },
  {
    id: 'env',
    name: 'Heal the Bay',
    initials: 'HB',
    // Was a logo.clearbit.com URL, which stopped resolving when HubSpot retired
    // the free API, so this sample rendered as a broken image.
    logoUrl:
      'https://t3.gstatic.com/faviconV2?client=SOCIAL&type=FAVICON&fallback_opts=TYPE,SIZE,URL&url=https%3A%2F%2Fhealthebay.org&size=256',
    color: '#7EB5A6',
    left: '62%',
    top: '38%',
  },
  {
    id: 'edu',
    name: 'Education nonprofit',
    initials: 'ED',
    color: '#6B9BD2',
    left: '72%',
    top: '58%',
  },
  {
    id: 'community',
    name: 'Community nonprofit',
    initials: 'CS',
    color: '#D4AF37',
    left: '38%',
    top: '68%',
  },
];
