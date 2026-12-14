import api from '@api/client';
import {
  NONPROFITS_PUBLIC_VIEW,
  queryNonprofitPublicFirst,
} from '@api/domains/nonprofitPublicColumns';
import { scoutApi } from '@api/domains/scout';
import { logoUrlFor, normalizeStoredLogoUrl } from './logoLookup';
import {
  acronymCandidatePattern,
  einSearchTerms,
  isAcronymMatch,
  looksLikeAcronym,
} from './nonprofitAcronym';
import { searchRorNonprofits, searchWikidataNonprofits } from './nonprofitGlobalSearch';
import {
  deduplicateNonprofits,
  getCachedSearchOutcome,
  getInstantNonprofitMatches,
  rankNonprofitResults,
  setCachedSearchOutcome,
} from './nonprofitSearchCache';

export interface FederatedNonprofit {
  id: string;
  name: string;
  ein: string | null;
  city: string;
  state: string;
  country?: string | null;
  address: string;
  zip: string;
  category: string;
  description: string;
  logo_url: string | null;
  website_url: string | null;
  /** Truthy means the org already has an owner. Test for truthiness only. */
  owner_id: string | boolean | null;
  source: 'mindlight' | 'propublica' | 'irs' | 'wikidata' | 'ror' | 'manual';
  is_verified: boolean;
  total_revenue: number | null;
  ntee_code: string | null;
}

export interface FederatedSearchOptions {
  signal?: AbortSignal;
}

export interface FederatedSearchOutcome {
  rows: FederatedNonprofit[];
  allSourcesFailed: boolean;
  failedSourceCount: number;
}

type NonprofitSearchBuilder = {
  select: (fields: string) => NonprofitSearchBuilder;
  or: (filters: string) => NonprofitSearchBuilder;
  order: (column: string, options: { ascending: boolean }) => NonprofitSearchBuilder;
  limit: (count: number) => NonprofitSearchBuilder;
};

type NonprofitSearchRow = Partial<FederatedNonprofit> & {
  id: string;
  name: string;
  annual_revenue?: number | null;
  location?: string | null;
};

type BmfSearchRow = Record<'ein_norm' | 'legal_name', string> &
  Partial<Record<'street' | 'city' | 'state' | 'zip', string | null>>;

type SourceRun = { rows: FederatedNonprofit[]; ok: boolean };

const EXTERNAL_TIMEOUT_MS = 2500;
const LOCAL_TIMEOUT_MS = 4000;

const withTimeout = <T>(p: Promise<T>, ms: number, fallback: T): Promise<T> =>
  Promise.race([p, new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms))]);

const titleCase = (str: string): string =>
  str
    .toLowerCase()
    .split(' ')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

export const isTestOrg = (name: string): boolean => /\btest\b/i.test(name);

export { formatEin } from './nonprofitFormatters';

function makeRow(
  id: string,
  name: string,
  source: FederatedNonprofit['source'],
  fields: Partial<FederatedNonprofit> = {},
): FederatedNonprofit {
  return {
    id,
    name,
    source,
    ein: fields.ein ?? null,
    city: fields.city ?? '',
    state: fields.state ?? '',
    country: fields.country ?? null,
    address: fields.address ?? '',
    zip: fields.zip ?? '',
    category: fields.category ?? '',
    description: fields.description ?? '',
    logo_url: fields.logo_url ?? null,
    website_url: fields.website_url ?? null,
    owner_id: fields.owner_id ?? null,
    is_verified: fields.is_verified ?? false,
    total_revenue: fields.total_revenue ?? null,
    ntee_code: fields.ntee_code ?? null,
  };
}

// Read from `nonprofits_public` first; `nonprofits.publicColumns.test.ts` verifies this literal.
const MINDLIGHT_SELECT =
  'id,name,ein,city,state,country,category,ntee_code,annual_revenue,description,logo_url,website_url,owner_id:is_claimed,location';
const MINDLIGHT_BASE_SELECT =
  'id,name,ein,city,state,country,category,ntee_code,annual_revenue,description,logo_url,website_url,owner_id,location';

function toMindLightRow(np: NonprofitSearchRow): FederatedNonprofit {
  const websiteUrl = np.website_url || null;
  const total_revenue =
    typeof np.annual_revenue === 'number' && Number.isFinite(np.annual_revenue)
      ? np.annual_revenue
      : null;
  return makeRow(np.id, np.name, 'mindlight', {
    ...np,
    address: np.location || '',
    logo_url: normalizeStoredLogoUrl(np.logo_url, websiteUrl),
    website_url: websiteUrl,
    is_verified: true,
    total_revenue,
  });
}

async function acronymCandidates(query: string): Promise<NonprofitSearchRow[]> {
  if (!looksLikeAcronym(query)) return [];
  try {
    const { data, error } = await withTimeout(
      api.query(NONPROFITS_PUBLIC_VIEW, (q: NonprofitSearchBuilder) =>
        q
          .select(MINDLIGHT_SELECT)
          .or(`name.ilike.${acronymCandidatePattern(query)}`)
          .order('quality_score', { ascending: false })
          .limit(200),
      ),
      LOCAL_TIMEOUT_MS,
      { data: null, error: new Error('Acronym search timed out.'), count: 0, hasMore: false },
    );
    if (error) throw error;
    return ((data as NonprofitSearchRow[] | null) || []).filter((np) =>
      isAcronymMatch(np.name, query),
    );
  } catch (err) {
    console.warn('[FederatedSearch] acronym arm failed:', (err as Error)?.message || err);
    return [];
  }
}

const searchArm = (q: NonprofitSearchBuilder, select: string, conditions: string) =>
  q.select(select).or(conditions).order('quality_score', { ascending: false }).limit(8);

async function searchMindLightDB(query: string): Promise<SourceRun> {
  const words = query.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return { rows: [], ok: true };

  const nameConditions = words.map((w) => `name.ilike.%${w}%`).join(',');
  let conditions = `and(${nameConditions}),location.ilike.%${query}%,name.ilike.%${query}%`;
  for (const term of einSearchTerms(query)) conditions += `,ein.ilike.%${term}%`;

  try {
    const [{ data, error }, acronymRows] = await Promise.all([
      withTimeout(
        queryNonprofitPublicFirst(
          (q: NonprofitSearchBuilder) => searchArm(q, MINDLIGHT_SELECT, conditions),
          (q: NonprofitSearchBuilder) => searchArm(q, MINDLIGHT_BASE_SELECT, conditions),
        ),
        LOCAL_TIMEOUT_MS,
        { data: null, error: new Error('Mind Light search timed out.'), count: 0, hasMore: false },
      ),
      acronymCandidates(query),
    ]);
    if (error) throw error;
    const rows = [...acronymRows, ...((data as NonprofitSearchRow[] | null) || [])]
      .filter((np) => !isTestOrg(np.name))
      .map(toMindLightRow);
    return { rows, ok: true };
  } catch (err) {
    console.error('[FederatedSearch] Mind Light DB search failed:', err);
    return { rows: [], ok: false };
  }
}

async function searchProPublica(query: string): Promise<SourceRun> {
  try {
    const { data, error } = await withTimeout(
      scoutApi.search(query, 8, { deep: false }),
      EXTERNAL_TIMEOUT_MS,
      { data: null, error: new Error('Scout search timed out.') },
    );
    if (error) throw error;
    const rows = (Array.isArray(data?.results) ? data.results : [])
      .filter((c) => c?.source === 'propublica' && !isTestOrg(String(c?.name || '')))
      .map((c) => {
        const websiteUrl = typeof c.website_url === 'string' ? c.website_url : null;
        const id = c.nonprofit_id || `propublica_${String(c.ein || c.name || '')}`;
        return makeRow(id, titleCase(String(c.name || '')), 'propublica', {
          ein: typeof c.ein === 'string' ? c.ein : null,
          city: titleCase(String(c.city || '')),
          state: String(c.state || '').toUpperCase(),
          country: 'US',
          logo_url: logoUrlFor(websiteUrl),
          website_url: websiteUrl,
        });
      });
    return { rows, ok: true };
  } catch (err) {
    console.warn('[FederatedSearch] ProPublica search failed:', (err as Error)?.message || err);
    return { rows: [], ok: false };
  }
}

async function searchIrsBmf(query: string): Promise<SourceRun> {
  try {
    const { data, error } = await withTimeout(
      api.rpc('search_bmf_nonprofits', { q: query, max_results: 8 }),
      EXTERNAL_TIMEOUT_MS,
      { data: null, error: new Error('IRS BMF search timed out.') },
    );
    if (error) throw error;
    const rows = ((data as BmfSearchRow[] | null) || [])
      .filter((row) => !isTestOrg(row.legal_name || ''))
      .map((row) =>
        makeRow(`irs_${row.ein_norm}`, titleCase(row.legal_name || ''), 'irs', {
          ein: row.ein_norm,
          city: titleCase(row.city || ''),
          state: (row.state || '').toUpperCase(),
          country: 'US',
          address: titleCase(row.street || ''),
          zip: (row.zip || '').slice(0, 5),
        }),
      );
    return { rows, ok: true };
  } catch (err) {
    console.warn('[FederatedSearch] IRS BMF search failed:', (err as Error)?.message || err);
    return { rows: [], ok: false };
  }
}

export async function federatedNonprofitSearchWithOutcome(
  query: string,
  onPartial?: (rows: FederatedNonprofit[]) => void,
  options?: FederatedSearchOptions,
): Promise<FederatedSearchOutcome> {
  if (!query || query.trim().length < 2 || options?.signal?.aborted) {
    return { rows: [], allSourcesFailed: false, failedSourceCount: 0 };
  }

  const cached = getCachedSearchOutcome(query);
  if (cached) {
    if (onPartial && cached.rows.length > 0) onPartial(cached.rows);
    return cached;
  }

  if (onPartial) {
    const instant = getInstantNonprofitMatches(query, 12);
    if (instant.length > 0) onPartial(instant);
  }

  const arms: Array<Promise<SourceRun>> = [
    searchMindLightDB(query),
    searchProPublica(query),
    searchIrsBmf(query),
    searchWikidataNonprofits(query, { signal: options?.signal }),
    searchRorNonprofits(query, { signal: options?.signal }),
  ];

  if (onPartial) {
    const settledRows: Array<FederatedNonprofit[] | null> = arms.map(() => null);
    arms.forEach((arm, index) => {
      void arm
        .then((run) => {
          settledRows[index] = run.rows;
          if (options?.signal?.aborted || run.rows.length === 0) return;
          const combined = settledRows.flatMap((b) => b ?? []).filter((r) => !isTestOrg(r.name));
          const ranked = rankNonprofitResults(deduplicateNonprofits(combined), query).slice(0, 12);
          if (ranked.length > 0) onPartial(ranked);
        })
        .catch(() => {});
    });
  }

  const runs = await Promise.all(arms);
  const merged = deduplicateNonprofits(runs.flatMap((run) => run.rows)).filter(
    (r) => !isTestOrg(r.name),
  );
  const failedSourceCount = runs.filter((run) => !run.ok).length;
  const outcome: FederatedSearchOutcome = {
    rows: rankNonprofitResults(merged, query).slice(0, 12),
    allSourcesFailed: failedSourceCount === runs.length,
    failedSourceCount,
  };

  if (!options?.signal?.aborted && !outcome.allSourcesFailed) {
    setCachedSearchOutcome(query, outcome);
  }
  return outcome;
}

export async function federatedNonprofitSearch(
  query: string,
  onPartial?: (rows: FederatedNonprofit[]) => void,
  options?: FederatedSearchOptions,
): Promise<FederatedNonprofit[]> {
  return (await federatedNonprofitSearchWithOutcome(query, onPartial, options)).rows;
}
