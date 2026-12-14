import { CURATED_HOMEPAGE_NONPROFITS } from '../data/curatedHomepageNonprofits';
import { normalizeStoredLogoUrl } from './logoLookup';
import { isAcronymMatch, isEinMatch, looksLikeAcronym } from './nonprofitAcronym';
import type { FederatedNonprofit, FederatedSearchOutcome } from './nonprofitFederatedSearch';

export const MAX_NONPROFIT_SEARCH_CACHE_ENTRIES = 64;
export const DEFAULT_NONPROFIT_SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry {
  outcome: FederatedSearchOutcome;
  expiresAt: number;
}

const SOURCE_RANK: Record<FederatedNonprofit['source'], number> = {
  mindlight: 0,
  propublica: 1,
  irs: 2,
  wikidata: 3,
  ror: 4,
  manual: 5,
};

const outcomeCache = new Map<string, CacheEntry>();
let curatedRowsCache: FederatedNonprofit[] | null = null;

const asString = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');
const asFiniteNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const isTestOrgName = (name: string): boolean => /\btest\b/i.test(name);
const cloneRow = (row: FederatedNonprofit): FederatedNonprofit => ({ ...row });
const normReg = (value: string | null | undefined): string =>
  (value ?? '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '');
const normName = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, '');
const normCountry = (c: string | null | undefined): string => (c ?? '').trim().toUpperCase();

function cloneOutcome(outcome: FederatedSearchOutcome): FederatedSearchOutcome {
  return {
    rows: outcome.rows.map(cloneRow),
    allSourcesFailed: outcome.allSourcesFailed,
    failedSourceCount: outcome.failedSourceCount,
  };
}

export function normalizeSearchQuery(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, ' ');
}

function mergeRecords(a: FederatedNonprofit, b: FederatedNonprofit): FederatedNonprofit {
  const [p, s] = SOURCE_RANK[b.source] < SOURCE_RANK[a.source] ? [b, a] : [a, b];
  return {
    ...p,
    ein: p.ein || s.ein,
    city: p.city || s.city,
    state: p.state || s.state,
    country: p.country || s.country || null,
    address: p.address || s.address,
    zip: p.zip || s.zip,
    category: p.category || s.category,
    description: p.description || s.description,
    logo_url: p.logo_url || s.logo_url,
    website_url: p.website_url || s.website_url,
    total_revenue: p.total_revenue ?? s.total_revenue,
    ntee_code: p.ntee_code || s.ntee_code,
  };
}

export function deduplicateNonprofits(results: FederatedNonprofit[]): FederatedNonprofit[] {
  const merged: FederatedNonprofit[] = [];
  for (const candidate of results) {
    const cReg = normReg(candidate.ein);
    const cName = normName(candidate.name);
    const cCountry = normCountry(candidate.country);
    const idx = merged.findIndex((existing) => {
      const eCountry = normCountry(existing.country);
      if (eCountry && cCountry && eCountry !== cCountry) return false;
      const eReg = normReg(existing.ein);
      return cReg && eReg ? cReg === eReg : Boolean(cName && cName === normName(existing.name));
    });
    if (idx >= 0) merged[idx] = mergeRecords(merged[idx], candidate);
    else merged.push(cloneRow(candidate));
  }
  return merged;
}

function isExactRegMatch(ein: string | null | undefined, query: string): boolean {
  if (isEinMatch(ein, query)) return true;
  const qNorm = normReg(query);
  return /\d/.test(qNorm) && qNorm.length >= 5 && normReg(ein) === qNorm;
}

export function rankNonprofitResults(
  rows: FederatedNonprofit[],
  query: string,
): FederatedNonprofit[] {
  const q = query.trim().toLowerCase();
  return [...rows].sort((a, b) => {
    const aEin = isExactRegMatch(a.ein, q);
    const bEin = isExactRegMatch(b.ein, q);
    if (aEin !== bEin) return aEin ? -1 : 1;
    if (a.is_verified !== b.is_verified) return a.is_verified ? -1 : 1;
    if (Boolean(a.owner_id) !== Boolean(b.owner_id)) return a.owner_id ? 1 : -1;
    const aStarts = a.name.toLowerCase().startsWith(q);
    const bStarts = b.name.toLowerCase().startsWith(q);
    if (aStarts !== bStarts) return aStarts ? -1 : 1;
    const aAcronym = isAcronymMatch(a.name, q);
    const bAcronym = isAcronymMatch(b.name, q);
    if (aAcronym !== bAcronym) return aAcronym ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function getCuratedRows(): FederatedNonprofit[] {
  if (curatedRowsCache) return curatedRowsCache;
  const converted: FederatedNonprofit[] = [];
  for (const raw of CURATED_HOMEPAGE_NONPROFITS) {
    if (raw.is_hidden === true) continue;
    const id = asString(raw.id);
    const name = asString(raw.name);
    if (!id || !name || isTestOrgName(name)) continue;
    const websiteUrl = asString(raw.website_url) || null;
    const ownerVal = raw.owner_id;
    const ownerId =
      typeof ownerVal === 'string'
        ? ownerVal.trim() || null
        : typeof ownerVal === 'boolean'
          ? ownerVal
          : null;

    converted.push({
      id,
      name,
      ein: asString(raw.ein) || null,
      city: asString(raw.city),
      state: asString(raw.state),
      country: asString(raw.country) || null,
      address: asString(raw.location),
      zip: '',
      category: asString(raw.category),
      description: asString(raw.description),
      logo_url: normalizeStoredLogoUrl(asString(raw.logo_url) || null, websiteUrl),
      website_url: websiteUrl,
      owner_id: ownerId,
      source: 'mindlight',
      is_verified: true,
      total_revenue: asFiniteNumber(raw.annual_revenue) ?? asFiniteNumber(raw.revenue),
      ntee_code: asString(raw.ntee_code) || null,
    });
  }
  curatedRowsCache = converted;
  return converted;
}

export function getCachedSearchOutcome(query: string): FederatedSearchOutcome | null {
  const key = normalizeSearchQuery(query);
  if (key.length < 2) return null;
  const entry = outcomeCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    outcomeCache.delete(key);
    return null;
  }
  outcomeCache.delete(key);
  outcomeCache.set(key, entry);
  return cloneOutcome(entry.outcome);
}

export function setCachedSearchOutcome(
  query: string,
  outcome: FederatedSearchOutcome,
  ttlMs: number = DEFAULT_NONPROFIT_SEARCH_CACHE_TTL_MS,
): void {
  const key = normalizeSearchQuery(query);
  if (key.length < 2 || outcome.allSourcesFailed) return;
  if (outcomeCache.has(key)) outcomeCache.delete(key);
  else if (outcomeCache.size >= MAX_NONPROFIT_SEARCH_CACHE_ENTRIES) {
    const oldestKey = outcomeCache.keys().next().value;
    if (typeof oldestKey === 'string') outcomeCache.delete(oldestKey);
  }
  outcomeCache.set(key, {
    outcome: cloneOutcome(outcome),
    expiresAt: Date.now() + Math.max(1, ttlMs),
  });
}

export function clearNonprofitSearchCache(): void {
  outcomeCache.clear();
}

function matchesCachedRow(row: FederatedNonprofit, q: string): boolean {
  const tokens = q.split(' ').filter(Boolean);
  if (tokens.length === 0) return false;
  const haystack = [row.name, row.city, row.state, row.country ?? '', row.ein ?? '']
    .join(' ')
    .toLowerCase();
  if (tokens.every((token) => haystack.includes(token))) return true;
  if (looksLikeAcronym(q) && isAcronymMatch(row.name, q)) return true;
  const qReg = normReg(q);
  return /\d/.test(qReg) && qReg.length >= 3 && normReg(row.ein).includes(qReg);
}

function matchesCuratedRow(row: FederatedNonprofit, q: string): boolean {
  const nameLower = row.name.toLowerCase();
  if (nameLower.startsWith(q) || nameLower.replace(/^the\s+/, '').startsWith(q)) return true;
  if (looksLikeAcronym(q) && isAcronymMatch(row.name, q)) return true;
  const qReg = normReg(q);
  return /\d/.test(qReg) && qReg.length >= 3 && normReg(row.ein).startsWith(qReg);
}

export function getInstantNonprofitMatches(query: string, limit = 12): FederatedNonprofit[] {
  const q = normalizeSearchQuery(query);
  if (q.length < 2) return [];

  const exact = getCachedSearchOutcome(q);
  if (exact && exact.rows.length > 0) return exact.rows.slice(0, limit);

  const now = Date.now();
  const collected: FederatedNonprofit[] = [];
  for (const [cachedKey, entry] of Array.from(outcomeCache.entries()).reverse()) {
    if (now > entry.expiresAt) {
      outcomeCache.delete(cachedKey);
      continue;
    }
    for (const row of entry.outcome.rows) {
      if (matchesCachedRow(row, q)) collected.push(row);
    }
  }
  for (const curated of getCuratedRows()) {
    if (matchesCuratedRow(curated, q)) collected.push(curated);
  }

  return rankNonprofitResults(deduplicateNonprofits(collected), q).slice(0, limit);
}
