import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  federatedNonprofitSearch,
  federatedNonprofitSearchWithOutcome,
  type FederatedNonprofit,
} from './nonprofitFederatedSearch';
import { clearNonprofitSearchCache } from './nonprofitSearchCache';
import { searchRorNonprofits, searchWikidataNonprofits } from './nonprofitGlobalSearch';
import api from '@api/client';
import { scoutApi } from '@api/domains/scout';

vi.mock('@api/client', () => ({
  default: {
    query: vi.fn(),
    rpc: vi.fn(),
  },
}));

vi.mock('@api/domains/scout', () => ({
  scoutApi: {
    search: vi.fn(),
  },
}));

vi.mock('./nonprofitGlobalSearch', () => ({
  searchWikidataNonprofits: vi.fn(),
  searchRorNonprofits: vi.fn(),
}));

const mockedQuery = vi.mocked(api.query);
const mockedRpc = vi.mocked(api.rpc);
const mockedScoutSearch = vi.mocked(scoutApi.search);
const mockedWikidata = vi.mocked(searchWikidataNonprofits);
const mockedRor = vi.mocked(searchRorNonprofits);

function emptyQueryResponse() {
  return { data: [], error: null, count: 0, hasMore: false };
}

describe('federatedNonprofitSearch', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    clearNonprofitSearchCache();
    mockedQuery.mockResolvedValue(emptyQueryResponse());
    mockedRpc.mockResolvedValue({ data: [], error: null });
    mockedScoutSearch.mockResolvedValue({ data: { results: [] }, error: null } as never);
    mockedWikidata.mockResolvedValue({ rows: [], ok: true });
    mockedRor.mockResolvedValue({ rows: [], ok: true });
  });

  afterEach(() => {
    clearNonprofitSearchCache();
    vi.clearAllMocks();
  });

  it('should return empty array if query is too short', async () => {
    const results = await federatedNonprofitSearch('a');
    expect(results).toEqual([]);
    expect(mockedQuery).not.toHaveBeenCalled();
    expect(mockedScoutSearch).not.toHaveBeenCalled();
  });

  it('populates city, state, country, ntee_code, and total_revenue from Mind Light rows and deduplicates with ProPublica', async () => {
    mockedQuery.mockResolvedValue({
      data: [
        {
          id: 'ml_123',
          name: 'Rivertown Nonprofit ML',
          ein: '12-3456789',
          city: 'Austin',
          state: 'TX',
          country: 'US',
          ntee_code: 'B20',
          annual_revenue: 845000,
          location: '123 ML St',
          category: 'Education',
          description: 'Test ML Description',
          logo_url: null,
          website_url: null,
          owner_id: null,
        },
      ],
      error: null,
      count: 1,
      hasMore: false,
    });

    mockedScoutSearch.mockResolvedValue({
      data: {
        results: [
          {
            source: 'propublica',
            nonprofit_id: null,
            ein: '12-3456789',
            name: 'Rivertown Nonprofit ML',
            city: 'Austin',
            state: 'TX',
          },
          {
            source: 'propublica',
            nonprofit_id: null,
            ein: '98-7654321',
            name: 'ProPublica Only Org',
            city: 'Other City',
            state: 'CA',
          },
        ],
      },
      error: null,
    } as never);

    const results = await federatedNonprofitSearch('Test');

    expect(results).toHaveLength(2);

    const deduplicatedML = results.find((r) => r.id === 'ml_123');
    expect(deduplicatedML).toBeDefined();
    expect(deduplicatedML?.source).toBe('mindlight');
    expect(deduplicatedML?.is_verified).toBe(true);
    expect(deduplicatedML?.city).toBe('Austin');
    expect(deduplicatedML?.state).toBe('TX');
    expect(deduplicatedML?.country).toBe('US');
    expect(deduplicatedML?.ntee_code).toBe('B20');
    expect(deduplicatedML?.total_revenue).toBe(845000);

    const ppOnly = results.find((r) => r.name === 'Propublica Only Org');
    expect(ppOnly).toBeDefined();
    expect(ppOnly?.source).toBe('propublica');
    expect(ppOnly?.is_verified).toBe(false);
    expect(ppOnly?.country).toBe('US');
  });

  it('should handle ProPublica fetch failure gracefully', async () => {
    mockedQuery.mockResolvedValue({
      data: [
        {
          id: 'ml_123',
          name: 'Rivertown Nonprofit ML',
          ein: '12-3456789',
        },
      ],
      error: null,
      count: 1,
      hasMore: false,
    });

    mockedScoutSearch.mockResolvedValue({
      data: null,
      error: new Error('Network error'),
    } as never);

    const results = await federatedNonprofitSearch('Test');
    expect(results).toHaveLength(1);
    expect(results[0].source).toBe('mindlight');
  });

  it('should handle Mind Light DB query failure gracefully', async () => {
    mockedQuery.mockResolvedValue({
      data: null,
      error: new Error('DB Error'),
      count: 0,
      hasMore: false,
    });

    mockedScoutSearch.mockResolvedValue({
      data: {
        results: [
          {
            source: 'propublica',
            nonprofit_id: null,
            ein: '98-7654321',
            name: 'ProPublica Only Org',
          },
        ],
      },
      error: null,
    } as never);

    const results = await federatedNonprofitSearch('Test');
    expect(results).toHaveLength(1);
    expect(results[0].source).toBe('propublica');
  });

  it('asks scout for the registry pass only, never the grounded web pass', async () => {
    await federatedNonprofitSearch('Rivertown');
    expect(mockedScoutSearch).toHaveBeenCalledWith('Rivertown', 8, { deep: false });
  });

  it('streams onPartial progressively as fast arms settle without waiting on slow arms', async () => {
    let resolveSlowScout!: (value: unknown) => void;
    mockedScoutSearch.mockReturnValue(
      new Promise((resolve) => {
        resolveSlowScout = resolve;
      }) as never,
    );

    const oxfamWikidata: FederatedNonprofit = {
      id: 'wikidata_Q191292',
      name: 'Oxfam GB',
      ein: '202918',
      city: '',
      state: '',
      country: 'GB',
      address: '',
      zip: '',
      category: '',
      description: 'British charity',
      logo_url: null,
      website_url: 'https://www.oxfam.org.uk',
      owner_id: null,
      source: 'wikidata',
      is_verified: false,
      total_revenue: null,
      ntee_code: null,
    };
    mockedWikidata.mockResolvedValue({ rows: [oxfamWikidata], ok: true });

    const partialCalls: FederatedNonprofit[][] = [];
    const searchPromise = federatedNonprofitSearchWithOutcome('Oxfam', (rows) => {
      partialCalls.push(rows);
    });

    // Flush microtasks so fast arms settle while ProPublica is still pending.
    await vi.waitFor(() => {
      expect(partialCalls.length).toBeGreaterThan(0);
    });
    expect(partialCalls[partialCalls.length - 1]?.[0]?.name).toBe('Oxfam GB');

    resolveSlowScout({ data: { results: [] }, error: null });
    const finalOutcome = await searchPromise;
    expect(finalOutcome.rows[0]?.name).toBe('Oxfam GB');
  });

  it('deduplicates across US + global sources by normalized ID and normalized (name + country) while keeping distinct countries separate', async () => {
    mockedWikidata.mockResolvedValue({
      ok: true,
      rows: [
        {
          id: 'wikidata_Q191292',
          name: 'Oxfam GB',
          ein: '202918',
          city: '',
          state: '',
          country: 'GB',
          address: '',
          zip: '',
          category: '',
          description: 'British charitable organization',
          logo_url: null,
          website_url: 'https://www.oxfam.org.uk',
          owner_id: null,
          source: 'wikidata',
          is_verified: false,
          total_revenue: null,
          ntee_code: null,
        },
        {
          id: 'wikidata_Q_OXFAM_CA',
          name: 'Oxfam',
          ein: '129716866RR0001',
          city: 'Ottawa',
          state: 'ON',
          country: 'CA',
          address: '',
          zip: '',
          category: '',
          description: 'Canadian charity',
          logo_url: null,
          website_url: 'https://www.oxfam.ca',
          owner_id: null,
          source: 'wikidata',
          is_verified: false,
          total_revenue: null,
          ntee_code: null,
        },
      ],
    });

    mockedRor.mockResolvedValue({
      ok: true,
      rows: [
        {
          id: 'ror_04fa4r544',
          name: 'Oxfam GB',
          ein: null,
          city: 'Oxford',
          state: 'ENG',
          country: 'GB',
          address: '',
          zip: '',
          category: '',
          description: '',
          logo_url: 'https://favicon.example/oxfam',
          website_url: 'https://www.oxfam.org.uk',
          owner_id: null,
          source: 'ror',
          is_verified: false,
          total_revenue: null,
          ntee_code: null,
        },
      ],
    });

    mockedScoutSearch.mockResolvedValue({
      data: {
        results: [
          {
            source: 'propublica',
            nonprofit_id: null,
            ein: '23-7069110',
            name: 'Oxfam',
            city: 'Boston',
            state: 'MA',
          },
        ],
      },
      error: null,
    } as never);

    const results = await federatedNonprofitSearch('Oxfam');
    // Oxfam GB from Wikidata + ROR merges into 1 enriched record; Oxfam (CA) and Oxfam (US) stay distinct.
    expect(results).toHaveLength(3);

    const gb = results.find((r) => r.country === 'GB');
    expect(gb).toMatchObject({
      name: 'Oxfam GB',
      ein: '202918',
      city: 'Oxford',
      country: 'GB',
      source: 'wikidata',
    });
  });

  it('caches settled outcomes and serves repeat queries without re-hitting network sources', async () => {
    mockedWikidata.mockResolvedValue({
      ok: true,
      rows: [
        {
          id: 'wikidata_Q_NARIKA',
          name: 'Narika',
          ein: '94-3178920',
          city: 'Fremont',
          state: 'CA',
          country: 'US',
          address: '',
          zip: '',
          category: '',
          description: 'Domestic violence advocacy nonprofit',
          logo_url: null,
          website_url: 'https://narika.org',
          owner_id: null,
          source: 'wikidata',
          is_verified: false,
          total_revenue: null,
          ntee_code: null,
        },
      ],
    });

    const first = await federatedNonprofitSearchWithOutcome('Narika');
    expect(first.rows[0]?.name).toBe('Narika');
    expect(mockedWikidata).toHaveBeenCalledTimes(1);

    const second = await federatedNonprofitSearchWithOutcome('  narika ');
    expect(second.rows[0]?.name).toBe('Narika');
    expect(mockedWikidata).toHaveBeenCalledTimes(1);
    expect(mockedQuery).toHaveBeenCalledTimes(2); // view + base fallback from first call only
  });

  describe('finds HDSA when someone types HDSA', () => {
    const NATIONAL = {
      id: 'ml_hdsa_national',
      name: "Huntington's Disease Society of America",
      ein: '13-3349872',
      location: 'New York, NY',
      category: 'Health',
      description: '',
      logo_url: null,
      website_url: null,
      owner_id: null,
    };
    const SPRINGFIELD = {
      id: 'ml_hchdsa',
      name: 'Hchdsa Charitable Foundation',
      ein: '04-1234567',
      location: 'Springfield, MA',
      category: 'Philanthropy',
      description: '',
      logo_url: null,
      website_url: null,
      owner_id: null,
    };

    function recordQueries(rows: unknown[]) {
      const orConditions: string[] = [];
      mockedQuery.mockImplementation(((_table: string, build: (q: unknown) => unknown) => {
        const recorder = {
          select: () => recorder,
          or: (c: string) => {
            orConditions.push(c);
            return recorder;
          },
          order: () => recorder,
          limit: () => recorder,
        };
        build(recorder);
        return Promise.resolve({ data: rows, error: null, count: rows.length, hasMore: false });
      }) as never);
      return orConditions;
    }

    it.each([['HDSA'], ['hdsa'], ['Huntington'], ['13-3349872'], ['133349872']])(
      '%s ranks the national organization first',
      async (query) => {
        recordQueries([SPRINGFIELD, NATIONAL]);
        const results = await federatedNonprofitSearch(query);
        expect(results[0]?.name).toBe(NATIONAL.name);
      },
    );

    it('keeps the Springfield foundation findable by its own name', async () => {
      recordQueries([SPRINGFIELD, NATIONAL]);
      const results = await federatedNonprofitSearch('Hchdsa');
      expect(results[0]?.name).toBe(SPRINGFIELD.name);
    });

    it('fetches first-letter candidates for an acronym, and never for 6-letter lowercase words like narika', async () => {
      const conditions = recordQueries([]);
      await federatedNonprofitSearch('HDSA');
      expect(conditions).toContain('name.ilike.h%');

      clearNonprofitSearchCache();
      conditions.length = 0;
      await federatedNonprofitSearch('narika');
      expect(conditions.some((c) => c === 'name.ilike.n%')).toBe(false);

      clearNonprofitSearchCache();
      conditions.length = 0;
      await federatedNonprofitSearch('Huntington');
      expect(conditions.some((c) => c === 'name.ilike.h%')).toBe(false);
    });

    it('searches a full EIN with and without its hyphen, whichever way it was typed', async () => {
      const conditions = recordQueries([]);
      await federatedNonprofitSearch('133349872');
      expect(conditions[0]).toContain('ein.ilike.%133349872%');
      expect(conditions[0]).toContain('ein.ilike.%13-3349872%');
    });
  });
});
