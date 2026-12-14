/**
 * Kindful, one page at a time (Edge / Deno runtime).
 *
 * The import job walks a bounded batch of pages per job, so it needs a single
 * page, not a whole walk. `fetchAll` in connectors/runtime/restApiKey.ts walks
 * to the end or to its `MAX_PAGES` ceiling (reporting truncation with a
 * checkpoint), but it does the whole walk in one call. This composes the same
 * pure pieces it is built from, one page at a time: the endpoint, paging and
 * items path from `kindfulSpec`, `pageParams`, `extractItems` and `nextPage`
 * for paging, `decideRetry` and `parseRetryAfter` for 429 and 5xx, and
 * `fetchGuardedRedirects` for the request. The page ceiling that `fetchAll`
 * enforces in one walk is applied across the whole continuation chain by
 * `runImport.ts`, which carries the running page count and stops at `MAX_PAGES`
 * too. A wait the remaining job budget cannot cover is not slept: it throws,
 * and the job's own retry (phil_jobs backoff) takes over. No `any`, no em dashes.
 */

import { fetchGuardedRedirects } from '../ssrfGuard.ts';
import { kindfulSpec } from '../connectors/specs/kindful.ts';
import { extractItems, nextPage, pageParams } from '../connectors/runtime/paging.ts';
import { decideRetry, parseRetryAfter } from '../connectors/runtime/retry.ts';
import {
  type ImportPage,
  type ImportPageSource,
  type ImportPhase,
  RateLimitRetryError,
} from './types.ts';

const API_BASE = 'https://app.kindful.com/api/v1/';

export type PageRequest = (
  url: string,
  init: { headers: Record<string, string> },
) => Promise<Response>;

export interface KindfulPageDeps {
  request?: PageRequest;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  /** Longest single wait this source will sleep before handing back to the queue. */
  maxWaitMs?: number;
}

/** The Rails-style token header Kindful's customer API takes (see KindfulAdapter). */
export function kindfulHeaders(apiKey: string): Record<string, string> {
  return { Authorization: `Token token="${apiKey}"`, Accept: 'application/json' };
}

export function kindfulPageUrl(phase: ImportPhase, page: number): string {
  const endpoint = kindfulSpec.endpoints[phase];
  const url = new URL(endpoint.path, API_BASE);
  const params = pageParams(endpoint.page, { index: page, taken: 0 });
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}

export function createKindfulPageSource(deps: KindfulPageDeps = {}): ImportPageSource {
  const send: PageRequest = deps.request ?? ((url, init) => fetchGuardedRedirects(url, init));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? (() => Date.now());
  const maxWaitMs = deps.maxWaitMs ?? 5_000;

  return {
    async fetchPage(phase, page, apiKey, signal): Promise<ImportPage> {
      const endpoint = kindfulSpec.endpoints[phase];
      const url = kindfulPageUrl(phase, page);
      for (let attempt = 1; ; attempt += 1) {
        if (signal.aborted) throw new Error('the import ran out of time');
        const response = await send(url, { headers: kindfulHeaders(apiKey) });
        if (response.ok) {
          const body: unknown = await response.json();
          const records = extractItems(body, endpoint);
          const state = nextPage(endpoint.page, { index: page, taken: 0 }, body, records.length);
          return { records, next: state ? state.index : null };
        }
        await response.body?.cancel();
        if (response.status === 401 || response.status === 403) {
          throw new KindfulAuthError(response.status);
        }
        const retryAfter = parseRetryAfter(response.headers.get('Retry-After'), now());
        const decision = decideRetry({ status: response.status, attempt, retryAfter });
        if (response.status === 429 && decision.retry && decision.delayMs > maxWaitMs) {
          throw new RateLimitRetryError(
            'kindful',
            decision.delayMs,
            `Kindful answered 429 on ${phase} page ${page + 1}`,
          );
        }
        if (!decision.retry || decision.delayMs > maxWaitMs) {
          throw new Error(`Kindful answered ${response.status} on ${phase} page ${page + 1}`);
        }
        await sleep(decision.delayMs);
      }
    },
  };
}

/** Kindful refused the saved token. Retrying cannot fix this; a new key can. */
export class KindfulAuthError extends Error {
  constructor(status: number) {
    super(`Kindful refused the saved API key (${status})`);
    this.name = 'KindfulAuthError';
  }
}
