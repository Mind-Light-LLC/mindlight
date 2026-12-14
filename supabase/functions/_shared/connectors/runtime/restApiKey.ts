/**
 * The `rest_api_key` transport runtime: walk a spec's endpoint and hand back
 * every record, correctly paged and politely retried.
 *
 * ── What this replaces ───────────────────────────────────────────────────────
 *
 * Thirteen adapters, 3,816 lines, each re-implementing the same four things:
 * build a request, walk the pages, survive a hiccup, upsert the rows. Measured
 * on 2026-08-27, the results of doing that thirteen times privately:
 *
 *   0 of 14 handle 429 or carry any backoff at all
 *   Salesforce takes `LIMIT 500` with no cursor loop
 *   Bloomerang takes `take=100` and stops
 *
 * Neither truncation errors and neither logs. A short list and a complete list
 * are the same shape on screen, so an org with 4,000 donors sees 500 and nobody
 * finds out until a number is questioned months later.
 *
 * A spec describes the endpoint; this executes it. The paging and retry
 * decisions are pure functions in sibling modules, so the cases that used to be
 * production incidents are unit tests.
 *
 * ── What it deliberately does NOT do ─────────────────────────────────────────
 *
 * No upsert, no database, no mapping to canonical shapes. This returns raw
 * provider records and a checkpoint. Persistence belongs to the caller because
 * custody differs per record (see CONNECTOR_MAPPING_LAYER.md), and a runtime
 * that wrote rows would have to know about that policy to be correct.
 */
import { fetchGuardedRedirects } from '../../ssrfGuard.ts';
import type { ConnectorSpec, EndpointSpec } from '../types.ts';
import { MAX_PAGES, extractItems, nextPage, pageParams, type PageState } from './paging.ts';
import { DEFAULT_RETRY, decideRetry, parseRetryAfter, type RetryPolicy } from './retry.ts';

/** Injected so the runtime is testable without a network or a clock. */
export interface RuntimeDeps {
  /**
   * HTTP, defaulting to `fetchGuardedRedirects`. Named `request` rather than
   * `fetch` because it is NOT bare fetch and must never become one.
   *
   * The URL here is assembled from a spec's `baseUrl` and endpoint path, so it
   * is caller-controlled, and the vendor controls where it redirects. A bare
   * fetch follows a 302 wherever it points: `scout/scraper.ts` and
   * `scout/discovery.ts` both validated hop zero and then handed the URL to a
   * bare fetch, so a public host answering 302 to 169.254.169.254 walked
   * straight through to cloud metadata. That is the incident SEC-08 was written
   * about, and it is why the guard re-validates every hop rather than the first.
   *
   * Tests inject a stub. Nothing else should: production has no reason to want
   * an unguarded connector fetch.
   */
  request?: (url: string, init: { headers: Record<string, string> }) => Promise<Response>;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
}

/** The guarded default. Every hop re-validated, private address space refused. */
const guardedRequest = (url: string, init: { headers: Record<string, string> }) =>
  fetchGuardedRedirects(url, init);

/** Resolve the auth headers for the next request. See `FetchAllOptions.authorize`. */
export type Authorize = () => Promise<Record<string, string>>;

/**
 * The auth state of one walk: the caller's static headers with the resolved
 * auth headers merged over them, re-resolvable after a 401.
 */
interface WalkAuth {
  slug: string;
  base: Record<string, string>;
  authorize?: Authorize;
  headers: Record<string, string>;
}

async function openAuth(options: FetchAllOptions): Promise<WalkAuth> {
  const resolved = options.authorize ? await options.authorize() : {};
  return {
    slug: options.spec.slug,
    base: options.headers,
    authorize: options.authorize,
    headers: { ...options.headers, ...resolved },
  };
}

export interface FetchAllOptions {
  spec: ConnectorSpec;
  /** Key into `spec.endpoints`. */
  endpoint: string;
  baseUrl: string;
  /** Header name to value. The caller resolves credentials; this never reads env. */
  headers: Record<string, string>;
  /**
   * Auth headers resolved on demand, for `rest_oauth` specs.
   *
   * Called once before the walk and merged over `headers`. When a page answers
   * 401 the runtime calls it once more and retries that page; a second 401 on
   * the same page throws naming the provider, because a token the vendor
   * rejects twice in a row is revoked, not expired, and no amount of retrying
   * fixes that. Without this callback a 401 fails the walk as any other 4xx.
   *
   * `BaseAdapter.withFreshAccessToken` is the intended callback. Before this
   * seam existed the runtime only took pre-resolved headers, so a token that
   * expired mid-walk (HubSpot's live for 30 minutes) failed the walk.
   */
  authorize?: Authorize;
  /** Only records modified at or after this. Requires `endpoint.since`. */
  since?: string;
  /** Resume a previous walk. */
  checkpoint?: PageState;
  deps: RuntimeDeps;
  retryPolicy?: RetryPolicy;
}

export interface FetchAllResult {
  records: unknown[];
  pages: number;
  /**
   * True when the walk stopped at MAX_PAGES with the vendor still offering more.
   * Reported rather than swallowed: an incomplete sync that reports success is
   * exactly the failure this runtime exists to end.
   */
  truncated: boolean;
  /** Where to resume. Absent when the walk finished. */
  checkpoint?: PageState;
  /** One line per retry, for the sync log. */
  retries: string[];
}

export interface FetchSinglePageOptions {
  spec: ConnectorSpec;
  /** Key into `spec.endpoints`. */
  endpoint: string;
  baseUrl: string;
  headers: Record<string, string>;
  authorize?: Authorize;
  since?: string;
  state?: PageState;
  deps: RuntimeDeps;
  retryPolicy?: RetryPolicy;
  /** Optional zero-based first page override (for example Neon CRM `currentPage=0`). */
  firstPageOverride?: 0 | 1;
  /** Ceiling on inline 429 wait before deferring to a delayed worker slice. */
  maxInlineWaitMs?: number;
  /** Factory for surfacing a slice-deferring error (such as `RateLimitRetryError`). */
  onRateLimitExceedsSlice?: (delayMs: number) => Error;
}

export interface FetchSinglePageResult {
  items: unknown[];
  nextState: PageState | null;
  retries: string[];
}

function buildUrl(
  baseUrl: string,
  endpoint: EndpointSpec,
  params: Record<string, string>,
  since: string | undefined,
): string {
  const url = new URL(endpoint.path, baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  // `since` is only sent when the endpoint declares which field carries it.
  // Guessing a name here would silently return everything on every sync.
  if (since && endpoint.since) url.searchParams.set(endpoint.since, since);
  return url.toString();
}

function resolvePageUrl(
  baseUrl: string,
  endpoint: EndpointSpec,
  page: EndpointSpec['page'],
  state: PageState,
  since: string | undefined,
): string {
  if (page.style === 'next_url' && state.cursor) {
    const resolved = new URL(state.cursor, baseUrl);
    const expectedOrigin = new URL(baseUrl).origin;
    if (resolved.origin !== expectedOrigin) {
      throw new Error(`connector continuation host mismatch: ${resolved.origin}`);
    }
    return resolved.toString();
  }
  return buildUrl(baseUrl, endpoint, pageParams(page, state), since);
}

/**
 * One request, with retries. Throws only when the decision says stop trying.
 *
 * A 401 is handled here and not in `decideRetry`: it is not a transient
 * failure to wait out, it is a credential to re-resolve. It consumes no
 * attempt from the 429/5xx table, and it is allowed exactly once per page.
 */
async function requestWithRetry(
  url: string,
  auth: WalkAuth,
  deps: RuntimeDeps,
  policy: RetryPolicy,
  retries: string[],
  rateLimitSlice?: {
    maxInlineWaitMs?: number;
    onRateLimitExceedsSlice?: (delayMs: number) => Error;
  },
): Promise<unknown> {
  const send = deps.request ?? guardedRequest;
  let reauthorized = false;
  for (let attempt = 1; ;) {
    let response: Response;
    try {
      response = await send(url, { headers: auth.headers });
    } catch (networkErr: unknown) {
      const detail = networkErr instanceof Error ? networkErr.message : String(networkErr);
      // SSRF guard refusals are security blocks, never transient network blips.
      if (/ssrf|forbidden|private|loopback|protocol|allowlist/i.test(detail)) {
        throw networkErr;
      }
      const decision = decideRetry({ status: 503, attempt, retryAfter: undefined, policy });
      if (!decision.retry) {
        throw new Error(
          `connector request failed: network timeout after ${attempt} attempts (${detail})`,
        );
      }
      retries.push(`network error (${detail}), waiting ${decision.delayMs}ms`);
      await deps.sleep(decision.delayMs);
      attempt += 1;
      continue;
    }
    if (response.ok) return await response.json();

    if (response.status === 401 && auth.authorize) {
      if (reauthorized) {
        throw new Error(
          `connector '${auth.slug}' request failed: 401 again after re-authorizing once, ` +
            `so the ${auth.slug} grant is revoked or expired and the workspace has to ` +
            'authorize the connection again',
        );
      }
      reauthorized = true;
      auth.headers = { ...auth.base, ...(await auth.authorize()) };
      retries.push('401 re-authorized once, retrying the same page');
      continue;
    }

    const retryAfter = parseRetryAfter(response.headers.get('Retry-After'), deps.now());
    const decision = decideRetry({ status: response.status, attempt, retryAfter, policy });
    const waitMs = retryAfter ?? decision.delayMs;
    if (
      response.status === 429 &&
      rateLimitSlice?.maxInlineWaitMs !== undefined &&
      rateLimitSlice.onRateLimitExceedsSlice &&
      waitMs > rateLimitSlice.maxInlineWaitMs
    ) {
      await response.body?.cancel().catch(() => {});
      throw rateLimitSlice.onRateLimitExceedsSlice(waitMs);
    }

    if (!decision.retry) {
      throw new Error(`connector request failed: ${response.status}, ${decision.reason}`);
    }
    retries.push(`${response.status} ${decision.reason}, waiting ${decision.delayMs}ms`);
    await deps.sleep(decision.delayMs);
    attempt += 1;
  }
}

/**
 * Fetch exactly one page of `options.endpoint` and compute the next `PageState`
 * across all 5 `PageSpec` styles (`cursor`, `offset`, `page`, `next_url`, and
 * `cursorFrom: 'last_item_id'`), reusing the SSRF guard, 401 re-auth, and 429
 * `Retry-After` policy of `fetchAll`.
 */
export async function fetchSinglePage(
  options: FetchSinglePageOptions,
): Promise<FetchSinglePageResult> {
  const { spec, baseUrl, since, deps } = options;
  const endpoint = spec.endpoints[options.endpoint];
  if (!endpoint) {
    throw new Error(`spec '${spec.slug}' has no endpoint '${options.endpoint}'`);
  }
  const pageSpec =
    options.firstPageOverride !== undefined && endpoint.page.style === 'page'
      ? { ...endpoint.page, firstPage: options.firstPageOverride }
      : endpoint.page;
  const auth = await openAuth(options);
  const policy = options.retryPolicy ?? DEFAULT_RETRY;
  const retries: string[] = [];
  const currentState: PageState = options.state ?? { index: 0, taken: 0 };
  const url = resolvePageUrl(baseUrl, endpoint, pageSpec, currentState, since);
  const body = await requestWithRetry(url, auth, deps, policy, retries, {
    maxInlineWaitMs: options.maxInlineWaitMs,
    onRateLimitExceedsSlice: options.onRateLimitExceedsSlice,
  });
  const items = extractItems(body, endpoint);
  const nextState = nextPage(pageSpec, currentState, body, items.length, items);
  return { items, nextState, retries };
}

/**
 * Walk one endpoint to the end, or to `MAX_PAGES`.
 *
 * Returns raw provider records in arrival order. Order is the vendor's, not
 * ours: imposing one here would mean buffering a whole sync to sort it.
 */
export async function fetchAll(options: FetchAllOptions): Promise<FetchAllResult> {
  const { spec, baseUrl, since, deps } = options;
  const endpoint = spec.endpoints[options.endpoint];
  if (!endpoint) {
    throw new Error(`spec '${spec.slug}' has no endpoint '${options.endpoint}'`);
  }

  // Resolved once up front so a walk with an expired stored token refreshes
  // before the first request rather than spending its one 401 on it.
  const auth = await openAuth(options);
  const policy = options.retryPolicy ?? DEFAULT_RETRY;
  const retries: string[] = [];
  const records: unknown[] = [];

  let state: PageState | null = options.checkpoint ?? { index: 0, taken: 0 };
  let pages = 0;

  while (state) {
    if (pages >= MAX_PAGES) {
      return { records, pages, truncated: true, checkpoint: state, retries };
    }
    const url = resolvePageUrl(baseUrl, endpoint, endpoint.page, state, since);
    const body = await requestWithRetry(url, auth, deps, policy, retries);

    const items = extractItems(body, endpoint);
    records.push(...items);
    pages += 1;

    state = nextPage(endpoint.page, state, body, items.length, items);
  }

  return { records, pages, truncated: false, retries };
}
