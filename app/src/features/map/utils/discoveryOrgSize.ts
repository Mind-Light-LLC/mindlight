import type { DiscoveryNonprofit, DiscoveryOrgSizeFilter } from '../types';

export type DiscoveryOrgSizeBand = Exclude<DiscoveryOrgSizeFilter, 'all'>;

const TIER_MAX: Record<DiscoveryOrgSizeBand, number> = {
  micro: 100_000,
  small: 500_000,
  medium: 2_000_000,
  large: 10_000_000,
  major: Number.POSITIVE_INFINITY,
};

const TIER_MIN: Record<DiscoveryOrgSizeBand, number> = {
  micro: 0,
  small: 100_000,
  medium: 500_000,
  large: 2_000_000,
  major: 10_000_000,
};

/** Sidebar labels for organization size filters. */
export const DISCOVERY_ORG_SIZE_OPTIONS: Array<{
  id: DiscoveryOrgSizeFilter;
  label: string;
  hint: string;
}> = [
  { id: 'all', label: 'All sizes', hint: 'Any annual budget' },
  { id: 'micro', label: 'Under $100K', hint: 'Grassroots & startup scale' },
  { id: 'small', label: '$100K – $500K', hint: 'Community nonprofits' },
  { id: 'medium', label: '$500K – $2M', hint: 'Established programs' },
  { id: 'large', label: '$2M – $10M', hint: 'Regional organizations' },
  { id: 'major', label: '$10M+', hint: 'Large institutions' },
];

const TIER_FROM_ESTIMATE: Record<string, DiscoveryOrgSizeBand> = {
  micro: 'micro',
  small: 'small',
  medium: 'medium',
  large: 'large',
  major: 'major',
  enterprise: 'major',
};

function toPositiveNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value;
}

/** Resolve annual budget from 990 / enrichment fields (same precedence as grant resonance). */
export function getDiscoveryAnnualRevenue(nonprofit: DiscoveryNonprofit): number | null {
  return toPositiveNumber(nonprofit.annual_revenue) ?? toPositiveNumber(nonprofit.revenue) ?? null;
}

export function getDiscoveryOrgSizeBand(
  nonprofit: DiscoveryNonprofit,
): DiscoveryOrgSizeBand | null {
  const revenue = getDiscoveryAnnualRevenue(nonprofit);
  if (revenue != null) {
    if (revenue < TIER_MAX.micro) return 'micro';
    if (revenue < TIER_MAX.small) return 'small';
    if (revenue < TIER_MAX.medium) return 'medium';
    if (revenue < TIER_MAX.large) return 'large';
    return 'major';
  }

  const tier = nonprofit.estimated_budget_tier?.toLowerCase().trim();
  if (tier && tier in TIER_FROM_ESTIMATE) {
    return TIER_FROM_ESTIMATE[tier];
  }
  return null;
}

export function matchesDiscoveryOrgSizeFilter(
  nonprofit: DiscoveryNonprofit,
  filter: DiscoveryOrgSizeFilter,
): boolean {
  if (filter === 'all') return true;
  const band = getDiscoveryOrgSizeBand(nonprofit);
  if (!band) return false;
  const revenue = getDiscoveryAnnualRevenue(nonprofit);
  if (revenue != null) {
    return revenue >= TIER_MIN[filter] && revenue < TIER_MAX[filter];
  }
  return band === filter;
}
