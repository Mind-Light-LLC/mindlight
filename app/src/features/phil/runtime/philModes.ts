import { colors } from '@styles/tokens';

export { UNIFIED_PHIL_ASSISTANT_KEY } from '@lib/philConstants';

export const PHIL_MODE_META: Record<
  string,
  {
    label: string;
    shortLabel: string;
    accentColor: string;
  }
> = {
  phil: { label: 'General', shortLabel: 'General', accentColor: '#D4AF37' },
  team: { label: 'Team', shortLabel: 'Team', accentColor: '#4A90D9' },
  financials: {
    label: 'Financials',
    shortLabel: 'Financials',
    accentColor: colors.financialManagementAccent,
  },
  grants: { label: 'Grants', shortLabel: 'Grants', accentColor: '#9B59B6' },
  donors: { label: 'Donors', shortLabel: 'Donors', accentColor: '#E74C3C' },
  campaigns: { label: 'Campaigns', shortLabel: 'Campaigns', accentColor: '#F39C12' },
  programs: { label: 'Programs', shortLabel: 'Programs', accentColor: '#1ABC9C' },
  events: { label: 'Events', shortLabel: 'Events', accentColor: '#E67E22' },
  volunteers: { label: 'Volunteers', shortLabel: 'Volunteers', accentColor: '#22C55E' },
};

export const getPhilModeMeta = (modeKey?: string | null) =>
  PHIL_MODE_META[modeKey || 'phil'] || PHIL_MODE_META.phil;

export const getPhilModeLabel = (modeKey?: string | null) => getPhilModeMeta(modeKey).label;

export const getPhilModeAccent = (modeKey?: string | null) => getPhilModeMeta(modeKey).accentColor;
