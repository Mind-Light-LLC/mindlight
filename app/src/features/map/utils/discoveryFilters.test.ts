import { describe, expect, it } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import {
  getDiscoveryCategoryIdsForOrg,
  getDiscoveryOrganizationType,
  matchesDiscoveryCategoryFilter,
  matchesDiscoveryTypeFilter,
  resolveDiscoveryCategoryId,
} from './discoveryFilters';

function np(partial: Partial<DiscoveryNonprofit> & { id: string }): DiscoveryNonprofit {
  return {
    latitude: 33.7,
    longitude: -117.9,
    ...partial,
  };
}

describe('discoveryFilters', () => {
  it('maps category aliases to catalog ids', () => {
    const org = np({
      id: '1',
      category: 'Human Services',
    });
    expect(resolveDiscoveryCategoryId(org)).toBe('Community Services');
    expect(matchesDiscoveryCategoryFilter(org, 'Community Services')).toBe(true);
  });

  it('matches multi-value categories', () => {
    const org = np({
      id: '2',
      category: 'Arts & Culture, Education',
    });
    expect(getDiscoveryCategoryIdsForOrg(org)).toEqual(['Arts & Culture', 'Education']);
    expect(matchesDiscoveryCategoryFilter(org, 'Education')).toBe(true);
    expect(matchesDiscoveryCategoryFilter(org, 'Environment')).toBe(false);
  });

  it('infers cause from NTEE when category is missing', () => {
    const org = np({
      id: '3',
      ntee_code: 'D20',
    });
    expect(resolveDiscoveryCategoryId(org)).toBe('Animal Welfare');
  });

  it('classifies organization type from NTEE and name', () => {
    expect(
      getDiscoveryOrganizationType(np({ id: 'u', ntee_code: 'B43', name: 'State College' })),
    ).toBe('University');
    expect(
      getDiscoveryOrganizationType(np({ id: 'h', ntee_code: 'E22', name: 'Regional Medical' })),
    ).toBe('Hospital');
    expect(
      getDiscoveryOrganizationType(np({ id: 'r', ntee_code: 'X20', name: 'Faith Community' })),
    ).toBe('Religious Center');
    expect(
      getDiscoveryOrganizationType(np({ id: 'f', ntee_code: 'T20', name: 'Family Fund' })),
    ).toBe('Foundation');
  });

  it('filters by explore-by-type selection', () => {
    const university = np({ id: 'u', name: 'Orange Coast College' });
    expect(matchesDiscoveryTypeFilter(university, 'University')).toBe(true);
    expect(matchesDiscoveryTypeFilter(university, 'Hospital')).toBe(false);
  });
});
