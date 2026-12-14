/**
 * Shared HTTP helpers for Candid APIs (Grants, News): subscription header + 429 backoff.
 * Trial tier: 10 calls/min per Candid docs — backoff reduces burst failures.
 */

import { fetchGuardedRedirects } from './ssrfGuard.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Guarded because this is an EXPORTED helper that takes a whole URL. Today its
 * only caller builds one from the `api.candid.org` constant, so a "the host is
 * fixed" allowlist entry would be true right now and silently false the first
 * time someone passes a URL they got from a row or a request body. Validating
 * here keeps the claim local to the function that does the fetching.
 */
export async function candidSubscriptionFetch(
  url: string,
  subscriptionKey: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  headers.set('Subscription-Key', String(subscriptionKey).trim());
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');

  const maxAttempts = 4;
  let backoffMs = 1200;
  let last: Response | null = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const res = await fetchGuardedRedirects(url, { ...init, headers });
    last = res;
    if (res.status !== 429) return res;

    const ra = res.headers.get('Retry-After');
    let wait = backoffMs;
    if (ra) {
      const seconds = Number(ra);
      if (Number.isFinite(seconds)) wait = Math.min(30_000, Math.max(500, seconds * 1000));
    }
    await sleep(wait);
    backoffMs = Math.min(backoffMs * 2, 20_000);
  }

  return last as Response;
}
