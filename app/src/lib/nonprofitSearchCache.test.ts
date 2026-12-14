import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit, FederatedSearchOutcome } from './nonprofitFederatedSearch';
import {
  DEFAULT_NONPROFIT_SEARCH_CACHE_TTL_MS,
  MAX_NONPROFIT_SEARCH_CACHE_ENTRIES,
  clearNonprofitSearchCache,
  getCachedSearchOutcome,
  getInstantNonprofitMatches,
  setCachedSearchOutcome,
} from './nonprofitSearchCache';

function makeRow(overrides: Partial<FederatedNonprofit> = {}): FederatedNonprofit {
  return {
    id: 'wikidata_Q191292',
    name: 'Oxfam GB',
    ein: '202918',
    city: 'Oxford',
    state: '',
    country: 'GB',
    address: '',
    zip: '',
    category: 'Humanitarian',
    description: 'British charitable organization',
    logo_url: null,
    website_url: 'https://www.oxfam.org.uk',
    owner_id: null,
    source: 'wikidata',
    is_verified: false,
    total_revenue: null,
    ntee_code: null,
    ...overrides,
  };
}

function makeOutcome(rows: FederatedNonprofit[], allSourcesFailed = false): FederatedSearchOutcome {
  return {
    rows,
    allSourcesFailed,
    failedSourceCount: allSourcesFailed ? 5 : 0,
  };
}

describe('nonprofitSearchCache', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    clearNonprofitSearchCache();
  });

  afterEach(() => {
    clearNonprofitSearchCache();
    vi.useRealTimers();
  });

  it('stores normalized query outcomes and clears everything via clearNonprofitSearchCache', () => {
    const oxfam = makeRow();
    setCachedSearchOutcome('  Oxfam   GB ', makeOutcome([oxfam]));

    const hit = getCachedSearchOutcome('oxfam gb');
    expect(hit?.rows).toHaveLength(1);
    expect(hit?.rows[0]?.name).toBe('Oxfam GB');

    clearNonprofitSearchCache();
    expect(getCachedSearchOutcome('oxfam gb')).toBeNull();
  });

  it('does not cache total source failures so retries hit the network', () => {
    setCachedSearchOutcome('oxfam', makeOutcome([], true));
    expect(getCachedSearchOutcome('oxfam')).toBeNull();
  });

  it('expires entries once TTL elapses', () => {
    setCachedSearchOutcome('oxfam', makeOutcome([makeRow()]), 1000);
    expect(getCachedSearchOutcome('oxfam')?.rows).toHaveLength(1);

    vi.advanceTimersByTime(1001);
    expect(getCachedSearchOutcome('oxfam')).toBeNull();
  });

  it('evicts the least-recently-used entry past max 64 entries and refreshes recency on read', () => {
    expect(MAX_NONPROFIT_SEARCH_CACHE_ENTRIES).toBe(64);
    expect(DEFAULT_NONPROFIT_SEARCH_CACHE_TTL_MS).toBeGreaterThanOrEqual(60_000);

    for (let i = 0; i < MAX_NONPROFIT_SEARCH_CACHE_ENTRIES; i += 1) {
      setCachedSearchOutcome(
        `org-${i}`,
        makeOutcome([makeRow({ id: `np_${i}`, name: `Org ${i}` })]),
      );
    }

    // Touch org-0 so org-1 becomes least-recently-used.
    expect(getCachedSearchOutcome('org-0')?.rows[0]?.id).toBe('np_0');

    setCachedSearchOutcome('org-64', makeOutcome([makeRow({ id: 'np_64', name: 'Org 64' })]));

    expect(getCachedSearchOutcome('org-0')?.rows[0]?.id).toBe('np_0');
    expect(getCachedSearchOutcome('org-1')).toBeNull();
    expect(getCachedSearchOutcome('org-64')?.rows[0]?.id).toBe('np_64');
  });

  it('warm-matches cached prefix results when the user types further characters', () => {
    const oxfamUk = makeRow({ id: 'wd_1', name: 'Oxfam GB', country: 'GB' });
    const oxfordHub = makeRow({ id: 'wd_2', name: 'Oxford Hub', ein: '1189578', country: 'GB' });
    setCachedSearchOutcome('oxf', makeOutcome([oxfamUk, oxfordHub]));

    const matches = getInstantNonprofitMatches('oxfam');
    expect(matches.map((r) => r.name)).toEqual(['Oxfam GB']);
  });

  it('returns instant 0ms matches from CURATED_HOMEPAGE_NONPROFITS without hidden/demo rows', () => {
    const horizon = getInstantNonprofitMatches('Horizon');
    expect(horizon.some((r) => r.name === 'Horizon Community Foundation')).toBe(true);
    expect(horizon[0]?.source).toBe('mindlight');
    expect(horizon[0]?.is_verified).toBe(true);

    const byEin = getInstantNonprofitMatches('95-1234567');
    expect(byEin.some((r) => r.name === 'Horizon Community Foundation')).toBe(true);

    // Hidden demo row must never appear, and dead Clearbit logos are normalized.
    const demo = getInstantNonprofitMatches('Mind Light Demo');
    expect(demo).toEqual([]);

    const clearbitHealed = getInstantNonprofitMatches('1111 Foundation');
    expect(clearbitHealed[0]?.logo_url).not.toContain('logo.clearbit.com');
  });
});
