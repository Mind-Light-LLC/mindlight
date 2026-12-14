import { describe, expect, it } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import { getDiscoveryOrgSizeBand, matchesDiscoveryOrgSizeFilter } from './discoveryOrgSize';

describe('discoveryOrgSize', () => {
  it('maps annual revenue into budget bands', () => {
    const np = { id: '1', annual_revenue: 250_000 } satisfies DiscoveryNonprofit;
    expect(getDiscoveryOrgSizeBand(np)).toBe('small');
    expect(matchesDiscoveryOrgSizeFilter(np, 'small')).toBe(true);
    expect(matchesDiscoveryOrgSizeFilter(np, 'micro')).toBe(false);
  });

  it('falls back to estimated_budget_tier when revenue is missing', () => {
    const np = {
      id: '2',
      estimated_budget_tier: 'large',
    } satisfies DiscoveryNonprofit;
    expect(getDiscoveryOrgSizeBand(np)).toBe('large');
    expect(matchesDiscoveryOrgSizeFilter(np, 'large')).toBe(true);
  });
});
