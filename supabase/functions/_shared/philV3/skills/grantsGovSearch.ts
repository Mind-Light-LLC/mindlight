/**
 * Grants.gov search2 client, the live lookup's federal lane. Authoritative for open
 * status and close date; one guarded POST at ask time, nothing stored, no amount or
 * eligibility invented. Self-contained: the ingestor using this endpoint is retiring.
 * No `any`. No em dashes.
 */

import { fetchGuardedRedirects } from '../../ssrfGuard.ts';

export const GRANTS_GOV_SEARCH_URL = 'https://api.grants.gov/v1/api/search2';

/** Eligibility codes 12 (501(c)(3) nonprofits, not higher ed) and 13 (other nonprofits). */
export const GRANTS_GOV_NONPROFIT_ELIGIBILITIES = '12|13';
export const GRANTS_GOV_OPEN_STATUSES = 'forecasted|posted';

/** NTEE major group to funding category, ONLY where the mapping is obvious. */
const NTEE_TO_CATEGORY: ReadonlyMap<string, string> = new Map(
  'A:AR|B:ED|C:ENV|E:HL|F:HL|I:LJL|J:ELT|K:FN|L:HO|P:ISS|S:CD'.split('|').map((pair) => {
    const [major, category] = pair.split(':');
    return [major, category];
  }),
);

export function fundingCategoryForNtee(nteeCode: string | null | undefined): string | null {
  const major = (nteeCode ?? '').trim().charAt(0).toUpperCase();
  return NTEE_TO_CATEGORY.get(major) ?? null;
}

export interface GrantsGovSearchRequest {
  keyword: string;
  oppStatuses: string;
  eligibilities: string;
  /** Empty when no category maps; then the body omits it. */
  fundingCategories: string;
  rows: number;
}

export interface GrantsGovHit {
  id: string;
  title: string;
  agency: string;
  /** ISO date, or null when Grants.gov states none. */
  closeDate: string | null;
  status: 'posted' | 'forecasted';
  url: string;
}

export function buildGrantsGovRequest(args: {
  keyword: string;
  nteeCode?: string | null;
  rows: number;
}): GrantsGovSearchRequest {
  return {
    keyword: args.keyword.trim(),
    oppStatuses: GRANTS_GOV_OPEN_STATUSES,
    eligibilities: GRANTS_GOV_NONPROFIT_ELIGIBILITIES,
    fundingCategories: fundingCategoryForNtee(args.nteeCode) ?? '',
    rows: args.rows,
  };
}

/** Grants.gov writes MM/DD/YYYY. Anything else is unknown, not guessed. */
export function parseGrantsGovDate(raw: unknown): string | null {
  const match = typeof raw === 'string' ? /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(raw.trim()) : null;
  if (!match) return null;
  const [, mm, dd, yyyy] = match;
  if (Number(mm) < 1 || Number(mm) > 12 || Number(dd) < 1 || Number(dd) > 31) return null;
  return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : typeof value === 'number' ? String(value) : '';
}

/** Parse a search2 body defensively. Keeps only posted or forecasted hits. Never throws. */
export function parseGrantsGovResponse(body: unknown): GrantsGovHit[] {
  if (typeof body !== 'object' || body === null) return [];
  const outer = body as Record<string, unknown>;
  const payload = (
    typeof outer.data === 'object' && outer.data !== null ? outer.data : outer
  ) as Record<string, unknown>;
  if (!Array.isArray(payload.oppHits)) return [];
  const parsed: GrantsGovHit[] = [];
  for (const entry of payload.oppHits) {
    if (typeof entry !== 'object' || entry === null) continue;
    const hit = entry as Record<string, unknown>;
    const id = text(hit.id);
    const title = text(hit.title);
    const status = text(hit.oppStatus).toLowerCase();
    if (!id || !title || (status !== 'posted' && status !== 'forecasted')) continue;
    parsed.push({
      id,
      title,
      agency: text(hit.agencyName) || text(hit.agency) || text(hit.agencyCode) || 'Federal agency',
      closeDate: parseGrantsGovDate(hit.closeDate),
      status,
      url: `https://www.grants.gov/search-results-detail/${encodeURIComponent(id)}`,
    });
  }
  return parsed;
}

/** True when the close date is before today (UTC). An unknown date is never expired. */
export function isGrantsGovHitExpired(hit: GrantsGovHit, now: Date): boolean {
  return hit.closeDate !== null && hit.closeDate < now.toISOString().slice(0, 10);
}

export type GrantsGovFetch = (url: string, init: RequestInit) => Promise<Response>;

/** One search2 query. Throws on a transport failure, a non-2xx, or a non-JSON body. */
export async function searchGrantsGov(
  request: GrantsGovSearchRequest,
  opts: { timeoutMs: number; fetcher?: GrantsGovFetch },
): Promise<GrantsGovHit[]> {
  const fetcher =
    opts.fetcher ?? ((url: string, init: RequestInit) => fetchGuardedRedirects(url, init));
  const { fundingCategories, ...rest } = request;
  const body = { ...rest, startRecordNum: 0, ...(fundingCategories ? { fundingCategories } : {}) };
  const response = await fetcher(GRANTS_GOV_SEARCH_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(opts.timeoutMs),
  });
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    throw new Error(`Grants.gov search returned HTTP ${response.status}`);
  }
  return parseGrantsGovResponse(await response.json());
}
