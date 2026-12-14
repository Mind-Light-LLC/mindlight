export const ATLAS_INTERNAL_NAME = 'ATLAS';

export const ATLAS_EVENT_THEMES = [
  { id: 'gala', label: 'Gala', shortLabel: 'Gala', color: '#D4AF37' },
  { id: 'fundraiser', label: 'Fundraiser', shortLabel: 'Fundraiser', color: '#27AE60' },
  { id: 'workshop', label: 'Workshop', shortLabel: 'Workshop', color: '#82B1FF' },
  { id: 'volunteer_day', label: 'Volunteer Day', shortLabel: 'Volunteer', color: '#F7786B' },
  { id: 'wellness_walk', label: 'Wellness Walk / Run', shortLabel: 'Walk / Run', color: '#69F0AE' },
  {
    id: 'community_gathering',
    label: 'Community Gathering',
    shortLabel: 'Gathering',
    color: '#B388FF',
  },
] as const;

export const EVENT_THEME_FROM_TEMPLATE_ID: Record<string, string> = {
  gala: 'gala',
  fundraiser: 'fundraiser',
  walk: 'wellness_walk',
  workshop: 'workshop',
  volunteer: 'volunteer_day',
};

const EVENT_THEME_LABELS = Object.fromEntries(
  ATLAS_EVENT_THEMES.map((theme) => [theme.id, theme.label]),
);

export const normalizeEventThemeId = (value?: string | null) => {
  if (!value) return null;
  const normalized = value.trim().toLowerCase();
  return EVENT_THEME_LABELS[normalized] ? normalized : null;
};

export const getEventThemeLabel = (value?: string | null) => {
  const normalized = normalizeEventThemeId(value);
  if (!normalized) return 'General event';
  return EVENT_THEME_LABELS[normalized];
};
