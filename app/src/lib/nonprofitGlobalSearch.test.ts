import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  formatNonUsCountry,
  searchRorNonprofits,
  searchWikidataNonprofits,
} from './nonprofitGlobalSearch';

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('nonprofitGlobalSearch', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  describe('searchWikidataNonprofits', () => {
    it('queries Wikidata with origin=*, filters to genuine nonprofits, and extracts country, registration IDs, website, logo, and description', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({
            search: [
              { id: 'Q191292', label: 'Oxfam', description: 'British charitable organization' },
              { id: 'Q5_HUMAN', label: 'Oxfam Founder', description: 'British activist' },
              {
                id: 'Q4167_DISAMBIG',
                label: 'Oxfam (disambiguation)',
                description: 'Wikimedia disambiguation page',
              },
              {
                id: 'Q6256_STATE',
                label: 'United Kingdom',
                description: 'island country in Europe',
              },
              { id: 'Q43229_CORP', label: 'Oxfam Logistics Corp', description: 'software company' },
              {
                id: 'Q43229_AID',
                label: 'Toronto Relief Association',
                description: 'Canadian humanitarian aid organization',
              },
              {
                id: 'Q_AU_CHARITY',
                label: 'Beyond Blue',
                description: 'Australian mental health organization',
              },
              { id: 'Q_NZ_CHARITY', label: 'KidsCan', description: 'charitable trust' },
            ],
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            entities: {
              Q191292: {
                id: 'Q191292',
                labels: { en: { value: 'Oxfam GB' } },
                descriptions: { en: { value: 'British charitable organization fighting poverty' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q708676' } } } }],
                  P17: [{ mainsnak: { datavalue: { value: { id: 'Q145' } } } }],
                  P3057: [{ mainsnak: { datavalue: { value: '202918' } } }],
                  P856: [{ mainsnak: { datavalue: { value: 'https://www.oxfam.org.uk' } } }],
                },
              },
              Q5_HUMAN: {
                id: 'Q5_HUMAN',
                labels: { en: { value: 'Oxfam Founder' } },
                descriptions: { en: { value: 'charity founder' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q5' } } } }],
                },
              },
              Q4167_DISAMBIG: {
                id: 'Q4167_DISAMBIG',
                labels: { en: { value: 'Oxfam' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q4167410' } } } }],
                },
              },
              Q6256_STATE: {
                id: 'Q6256_STATE',
                labels: { en: { value: 'United Kingdom' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q6256' } } } }],
                },
              },
              Q43229_CORP: {
                id: 'Q43229_CORP',
                labels: { en: { value: 'Oxfam Logistics Corp' } },
                descriptions: { en: { value: 'commercial logistics company' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q43229' } } } }],
                },
              },
              Q43229_AID: {
                id: 'Q43229_AID',
                labels: { en: { value: 'Toronto Relief Association' } },
                descriptions: { en: { value: 'Canadian humanitarian aid organization' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q15911314' } } } }],
                  P17: [{ mainsnak: { datavalue: { value: { id: 'Q16' } } } }],
                  P8982: [{ mainsnak: { datavalue: { value: '119249795RR0001' } } }],
                  P856: [{ mainsnak: { datavalue: { value: 'https://torontorelief.ca' } } }],
                },
              },
              Q_AU_CHARITY: {
                id: 'Q_AU_CHARITY',
                labels: { en: { value: 'Beyond Blue' } },
                descriptions: { en: { value: 'mental health body' } },
                claims: {
                  // Included via charity registration claim P3500 + ccTLD fallback (.org.au -> AU)
                  P3500: [{ mainsnak: { datavalue: { value: '87093863466' } } }],
                  P856: [{ mainsnak: { datavalue: { value: 'https://www.beyondblue.org.au' } } }],
                },
              },
              Q_NZ_CHARITY: {
                id: 'Q_NZ_CHARITY',
                labels: { en: { value: 'KidsCan' } },
                descriptions: { en: { value: 'New Zealand charity' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q163740' } } } }],
                  P2769: [{ mainsnak: { datavalue: { value: 'CC24170' } } }],
                  P856: [{ mainsnak: { datavalue: { value: 'https://www.kidscan.org.nz' } } }],
                },
              },
            },
          }),
        );

      const res = await searchWikidataNonprofits('oxfam');
      expect(res.ok).toBe(true);

      const firstUrl = String(fetchMock.mock.calls[0]?.[0] ?? '');
      const secondUrl = String(fetchMock.mock.calls[1]?.[0] ?? '');
      expect(firstUrl).toContain('https://www.wikidata.org/w/api.php');
      expect(firstUrl).toContain('action=wbsearchentities');
      expect(firstUrl).toContain('origin=*');
      expect(secondUrl).toContain('action=wbgetentities');
      expect(secondUrl).toContain('origin=*');

      expect(res.rows.map((r) => r.name)).toEqual([
        'Oxfam GB',
        'Toronto Relief Association',
        'Beyond Blue',
        'KidsCan',
      ]);

      expect(res.rows[0]).toMatchObject({
        id: 'wikidata_Q191292',
        name: 'Oxfam GB',
        ein: '202918',
        country: 'GB',
        description: 'British charitable organization fighting poverty',
        website_url: 'https://www.oxfam.org.uk',
        source: 'wikidata',
        is_verified: false,
      });
      expect(res.rows[0]?.logo_url).toContain('oxfam.org.uk');

      expect(res.rows[1]).toMatchObject({
        ein: '119249795RR0001',
        country: 'CA',
      });
      expect(res.rows[2]).toMatchObject({
        ein: '87093863466',
        country: 'AU',
      });
      expect(res.rows[3]).toMatchObject({
        ein: 'CC24170',
        country: 'NZ',
      });
    });

    it('supports P1297 US EIN and Q79913/Q157031/Q130370882/Q484652 nonprofit classes', async () => {
      fetchMock
        .mockResolvedValueOnce(
          jsonResponse({
            search: [{ id: 'Q_NARIKA', label: 'Narika', description: 'nonprofit' }],
          }),
        )
        .mockResolvedValueOnce(
          jsonResponse({
            entities: {
              Q_NARIKA: {
                id: 'Q_NARIKA',
                labels: { en: { value: 'Narika' } },
                descriptions: { en: { value: 'domestic violence advocacy organization' } },
                claims: {
                  P31: [{ mainsnak: { datavalue: { value: { id: 'Q130370882' } } } }],
                  P17: [{ mainsnak: { datavalue: { value: { id: 'Q30' } } } }],
                  P1297: [{ mainsnak: { datavalue: { value: '94-3178920' } } }],
                  P856: [{ mainsnak: { datavalue: { value: 'https://narika.org' } } }],
                },
              },
            },
          }),
        );

      const res = await searchWikidataNonprofits('Narika');
      expect(res.ok).toBe(true);
      expect(res.rows[0]).toMatchObject({
        name: 'Narika',
        ein: '94-3178920',
        country: 'US',
        website_url: 'https://narika.org',
        source: 'wikidata',
      });
    });
  });

  describe('searchRorNonprofits', () => {
    it('queries ROR v2 types:nonprofit and maps display name, city, country ISO-2, subdivision, website, and logo', async () => {
      fetchMock.mockResolvedValueOnce(
        jsonResponse({
          items: [
            {
              id: 'https://ror.org/04fa4r544',
              status: 'active',
              names: [
                { value: 'Oxfam Great Britain', types: ['alias'], lang: 'en' },
                { value: 'Oxfam GB', types: ['ror_display', 'label'], lang: 'en' },
              ],
              types: ['nonprofit'],
              links: [{ type: 'website', value: 'https://www.oxfam.org.uk' }],
              locations: [
                {
                  geonames_details: {
                    name: 'Oxford',
                    country_code: 'GB',
                    country_name: 'United Kingdom',
                    country_subdivision_code: 'ENG',
                    country_subdivision_name: 'England',
                  },
                },
              ],
            },
            {
              id: 'https://ror.org/01ca99999',
              status: 'active',
              names: [{ value: 'Heart and Stroke Foundation of Canada', types: ['ror_display'] }],
              types: ['nonprofit'],
              links: [{ type: 'website', value: 'https://www.heartandstroke.ca' }],
              locations: [
                {
                  geonames_details: {
                    name: 'Toronto',
                    country_code: 'CA',
                    country_subdivision_code: 'CA-ON',
                  },
                },
              ],
            },
          ],
        }),
      );

      const res = await searchRorNonprofits('Oxfam');
      expect(res.ok).toBe(true);
      const calledUrl = String(fetchMock.mock.calls[0]?.[0] ?? '');
      expect(calledUrl).toContain('https://api.ror.org/v2/organizations');
      expect(calledUrl).toContain('filter=types%3Anonprofit');
      expect(calledUrl).toContain('query=Oxfam');

      expect(res.rows[0]).toMatchObject({
        id: 'ror_04fa4r544',
        name: 'Oxfam GB',
        city: 'Oxford',
        state: 'ENG',
        country: 'GB',
        website_url: 'https://www.oxfam.org.uk',
        source: 'ror',
        is_verified: false,
      });
      expect(res.rows[0]?.logo_url).toContain('oxfam.org.uk');

      expect(res.rows[1]).toMatchObject({
        id: 'ror_01ca99999',
        name: 'Heart and Stroke Foundation of Canada',
        city: 'Toronto',
        state: 'ON',
        country: 'CA',
        source: 'ror',
      });
    });
  });

  describe('AbortSignal, bounded timeout, and error resilience', () => {
    it('never throws on network error and returns ok: false', async () => {
      fetchMock.mockRejectedValue(new Error('Network offline'));

      const [wd, ror] = await Promise.all([
        searchWikidataNonprofits('oxfam'),
        searchRorNonprofits('oxfam'),
      ]);
      expect(wd).toEqual({ rows: [], ok: false });
      expect(ror).toEqual({ rows: [], ok: false });
    });

    it('respects caller AbortSignal and bounded timeout (~2000ms)', async () => {
      vi.useFakeTimers();
      fetchMock.mockImplementation(
        (_input, init) =>
          new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(new DOMException('Aborted', 'AbortError'));
            });
          }),
      );

      // Caller abort
      const callerController = new AbortController();
      const wdPromise = searchWikidataNonprofits('oxfam', { signal: callerController.signal });
      callerController.abort();
      await expect(wdPromise).resolves.toEqual({ rows: [], ok: false });

      // Bounded internal timeout (~2000ms)
      const rorPromise = searchRorNonprofits('oxfam');
      await vi.advanceTimersByTimeAsync(2050);
      await expect(rorPromise).resolves.toEqual({ rows: [], ok: false });
    });
  });

  describe('formatNonUsCountry', () => {
    it('formats non-US ISO-2 codes to English names and returns empty string for US', () => {
      expect(formatNonUsCountry('US')).toBe('');
      expect(formatNonUsCountry(null)).toBe('');
      expect(formatNonUsCountry('GB')).toBe('United Kingdom');
      expect(formatNonUsCountry('CA')).toBe('Canada');
    });
  });
});
