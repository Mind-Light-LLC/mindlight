/**
 * The live lookup's real I/O: org-owned dedupe keys (`nonprofit_grant_applications`, and
 * `grant_discovery_dismissals` by URL; never the catalog), Grants.gov, and the guarded
 * page fetch.
 * No `any`. No em dashes.
 */

import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import { fetchGuardedRedirects } from '../../ssrfGuard.ts';
import type { CorpusKeyRow } from './grantLiveScan.io.ts';
import { CONFIRM_BUDGET } from './grantLiveScanConfirm.ts';
import { LOOKUP_BUDGET } from './grantLiveScanSearch.ts';
import {
  searchGrantsGov,
  type GrantsGovHit,
  type GrantsGovSearchRequest,
} from './grantsGovSearch.ts';

export interface TrackedKeys {
  tracked: CorpusKeyRow[];
  /** URLs the org dismissed. A correction (`wrongly_excluded`) is not a dismissal. */
  dismissedUrls: string[];
}

const TRACKED_READ_LIMIT = 500;

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

export async function loadTrackedKeysFor(
  client: SupabaseClient,
  nonprofitId: string,
): Promise<TrackedKeys> {
  const [grants, dismissals] = await Promise.all([
    client
      .from('nonprofit_grant_applications')
      .select('title, grant_name, funder_name')
      .eq('nonprofit_id', nonprofitId)
      .limit(TRACKED_READ_LIMIT),
    client
      .from('grant_discovery_dismissals')
      .select('opportunity_url, reason')
      .eq('nonprofit_id', nonprofitId)
      .is('deleted_at', null)
      .limit(TRACKED_READ_LIMIT),
  ]);
  const error = grants.error ?? dismissals.error;
  if (error) throw new Error(`tracked-key read failed: ${error.message}`);
  const rows = (data: unknown): Record<string, unknown>[] =>
    Array.isArray(data) ? (data as Record<string, unknown>[]) : [];
  return {
    tracked: rows(grants.data).map((row) => ({
      applicationUrl: null,
      additionalInfoUrl: null,
      title: str(row.title) || str(row.grant_name),
      funderName: str(row.funder_name),
    })),
    dismissedUrls: rows(dismissals.data).flatMap((row) =>
      str(row.opportunity_url) && row.reason !== 'wrongly_excluded'
        ? [str(row.opportunity_url)]
        : [],
    ),
  };
}

export function searchGrantsGovLane(request: GrantsGovSearchRequest): Promise<GrantsGovHit[]> {
  return searchGrantsGov(request, { timeoutMs: LOOKUP_BUDGET.federalTimeoutMs });
}

/**
 * Fetch one candidate page through the SSRF guard, reading at most `maxPageBytes`.
 * Null on any failure, a non-text body, or a timeout.
 */
export async function fetchCandidatePage(url: string): Promise<string | null> {
  try {
    const response = await fetchGuardedRedirects(url, {
      headers: { Accept: 'text/html,text/plain' },
      signal: AbortSignal.timeout(CONFIRM_BUDGET.pageTimeoutMs),
    });
    const type = response.headers.get('content-type') ?? '';
    if (!response.ok || !/text\/(html|plain)/i.test(type) || !response.body) {
      await response.body?.cancel().catch(() => {});
      return null;
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = '';
    let bytes = 0;
    while (bytes < CONFIRM_BUDGET.maxPageBytes) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      bytes += value.byteLength;
      html += decoder.decode(value, { stream: true });
    }
    await reader.cancel().catch(() => {});
    return html;
  } catch {
    return null;
  }
}
