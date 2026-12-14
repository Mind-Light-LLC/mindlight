/**
 * Candid Grants API client for Phil partner connector.
 * Docs: https://developer.candid.org/reference/get-started-with-grants-api
 * Base: https://api.candid.org/grants/v1
 */
import { candidSubscriptionFetch } from './candidHttp.ts';

export type CandidGrantRowBrief = {
  funder_name: string;
  recip_name: string;
  amount_usd: number | null;
  year_issued: string | null;
  grant_description: string;
  grant_subject_tran: string;
  funder_profile_url: string | null;
  grant_key: string | null;
};

export type CandidPhilSnapshot = {
  configured: boolean;
  errorCode?: string;
  errorDetail?: string;
  totalHits?: number;
  rowsReturned: number;
  grants: CandidGrantRowBrief[];
  attribution: string;
};

const CANDID_TRANSACTIONS_URL = 'https://api.candid.org/grants/v1/transactions';
/** One page only; cap rows and field sizes to keep Phil sourceContext JSON small. */
const MAX_ROWS = 8;
const DESC_MAX = 220;
const FETCH_TIMEOUT_MS = 12_000;

const clampQuery = (prompt: string) => {
  const t = String(prompt || '')
    .trim()
    .replace(/\s+/g, ' ');
  if (t.length <= 280) return t;
  return t.slice(0, 280);
};

const asString = (v: unknown) => (v == null ? '' : String(v));

const rowToBrief = (row: Record<string, unknown>): CandidGrantRowBrief => ({
  funder_name: asString(row.funder_name),
  recip_name: asString(row.recip_name),
  amount_usd:
    typeof row.amount_usd === 'number' && Number.isFinite(row.amount_usd) ? row.amount_usd : null,
  year_issued: row.year_issued == null ? null : asString(row.year_issued),
  grant_description: asString(row.grant_description).slice(0, DESC_MAX),
  grant_subject_tran: asString(row.grant_subject_tran).slice(0, 160),
  funder_profile_url: row.funder_profile_url == null ? null : asString(row.funder_profile_url),
  grant_key: row.grant_key == null ? null : asString(row.grant_key),
});

/**
 * Pulls a small sample of foundation grant transactions for Phil grounding.
 * Never throws; returns structured snapshot for sourceContext.
 */
export async function fetchCandidPhilSnapshot(
  userPrompt: string,
  subscriptionKey: string | undefined,
): Promise<CandidPhilSnapshot> {
  const attribution =
    'Candid Grants API — historical foundation grant transactions. Data © Candid; see https://candid.org/';

  if (!subscriptionKey || !String(subscriptionKey).trim()) {
    return {
      configured: false,
      rowsReturned: 0,
      grants: [],
      attribution,
    };
  }

  const query = clampQuery(userPrompt) || 'nonprofit program support';
  const url = new URL(CANDID_TRANSACTIONS_URL);
  url.searchParams.set('query', query);
  url.searchParams.set('format', 'json');
  url.searchParams.set('page', '1');
  url.searchParams.set('include_gov', 'no');

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    const res = await candidSubscriptionFetch(url.toString(), String(subscriptionKey).trim(), {
      signal: controller.signal,
    });

    if (!res.ok) {
      const detail = (await res.text()).slice(0, 400);
      return {
        configured: true,
        errorCode: String(res.status),
        errorDetail: detail || res.statusText,
        rowsReturned: 0,
        grants: [],
        attribution,
      };
    }

    const json = (await res.json()) as Record<string, unknown>;
    const data = json?.data as Record<string, unknown> | undefined;
    const rows = Array.isArray(data?.rows) ? (data!.rows as Record<string, unknown>[]) : [];
    const brief = rows.slice(0, MAX_ROWS).map(rowToBrief);
    const totalHits = typeof data?.total_hits === 'number' ? data.total_hits : undefined;

    return {
      configured: true,
      totalHits,
      rowsReturned: brief.length,
      grants: brief,
      attribution,
    };
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    const msg = aborted
      ? `Request timed out after ${FETCH_TIMEOUT_MS / 1000}s`
      : e instanceof Error
        ? e.message
        : 'Candid request failed';
    return {
      configured: true,
      errorCode: aborted ? 'timeout' : 'network',
      errorDetail: msg,
      rowsReturned: 0,
      grants: [],
      attribution,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
