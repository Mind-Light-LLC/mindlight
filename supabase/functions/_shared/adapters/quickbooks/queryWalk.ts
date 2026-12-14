/**
 * Walk one QuickBooks query endpoint to the end, politely.
 *
 * ── Why this is not `connectors/runtime/restApiKey.ts` ───────────────────────
 *
 * `fetchAll` puts a `PageSpec`'s parameters on the URL as query parameters.
 * QuickBooks' paging is not carried in query parameters: the request is
 * `/v3/company/{realmId}/query?query=<text>` and the paging is two clauses
 * INSIDE that text, `STARTPOSITION` and `MAXRESULTS`. An `&STARTPOSITION=501`
 * appended to the URL is a parameter Intuit ignores, so every page would come
 * back identical, `nextPage` would see a full page every time, and the walk
 * would spin to the ceiling duplicating one page. That is worse than the
 * truncation it was meant to fix.
 *
 * So QuickBooks owns its URL, the way Plaid owns its POST body
 * (`../../plaid/transactionsSyncWalk.ts`) and Stripe owns its SDK call
 * (`../../stripe/listWalk.ts`).
 *
 * ── What it deliberately does NOT own ────────────────────────────────────────
 *
 * Everything except the URL. The decision to fetch another page is `nextPage`
 * from `runtime/paging.ts`, the records come out of a response through
 * `extractItems`, the ceiling is the shared `MAX_PAGES`, and the 429 rule is
 * `decideRetry` from `runtime/retry.ts`, so the vendor's own `Retry-After` is
 * honoured here by the same code that honours it everywhere else. K4 says
 * paging and retry live once; this module is a URL builder with a loop around
 * those decisions, not a second copy of them.
 *
 * ── What it fixes ────────────────────────────────────────────────────────────
 *
 * `QuickBooksAdapter.fullSync` issued six one-shot queries with no
 * `STARTPOSITION` and no loop, so an organization with more than 500 purchases
 * synced its 500 most recent ones and reported success. Nothing in it mentioned
 * 429, `Retry-After` or backoff, so a rate limit failed the whole sync. Both are
 * now handled, and reaching the page ceiling is REPORTED as `truncated` rather
 * than returned as a clean result.
 */
import { fetchGuardedRedirects } from '../../ssrfGuard.ts';
import {
  MAX_PAGES,
  extractItems,
  nextPage,
  type PageState,
} from '../../connectors/runtime/paging.ts';
import {
  DEFAULT_RETRY,
  decideRetry,
  parseRetryAfter,
  type RetryPolicy,
} from '../../connectors/runtime/retry.ts';
import type { Authorize, RuntimeDeps } from '../../connectors/runtime/restApiKey.ts';
import {
  QB_PAGE_SIZE,
  QB_QUERIES,
  qbQueryPath,
  quickbooksSpec,
  type QuickBooksEndpoint,
} from '../../connectors/specs/quickbooks.ts';

export type { QuickBooksEndpoint };

/** The guarded default. Every redirect hop re-validated (SEC-08). */
const guardedRequest = (url: string, init: { headers: Record<string, string> }) =>
  fetchGuardedRedirects(url, init);

/** Sent on every read. QuickBooks answers XML without it. */
const BASE_HEADERS: Record<string, string> = { Accept: 'application/json' };

export interface QuickBooksWalkResult {
  /** Raw QuickBooks objects in arrival order. The order is Intuit's, not ours. */
  records: Record<string, unknown>[];
  /** Successful responses consumed. */
  pages: number;
  /**
   * True when the walk stopped at the page ceiling with QuickBooks still
   * offering a full page. Never swallowed: an incomplete sync that reports
   * success is the failure this module exists to end.
   */
  truncated: boolean;
  /** One line per retried request, for the sync log. */
  retries: string[];
}

export interface QuickBooksWalkOptions {
  endpoint: QuickBooksEndpoint;
  /** `https://<host>/v3/company/<realmId>`, with or without a trailing slash. */
  baseUrl: string;
  /**
   * Auth headers resolved on demand. Called once before the walk and once more
   * if a page answers 401; see `QuickBooksAdapter.oauthHeaders`, where the
   * second call forces a refresh rather than handing back the token Intuit just
   * rejected.
   */
  authorize: Authorize;
  deps: RuntimeDeps;
  policy?: RetryPolicy;
  maxPages?: number;
}

/**
 * The request URL for one page.
 *
 * Page one carries NO `STARTPOSITION`, which makes it byte-for-byte the request
 * this connector has always sent to live company files, and byte-for-byte the
 * path the spec declares. `STARTPOSITION` is one-based (the position of the
 * first row to return) while `PageState.taken` counts rows already read, hence
 * the `+ 1`; that is the only number in this file that could not be read off the
 * shipped adapter, because the shipped adapter never paged.
 */
export function qbPageUrl(baseUrl: string, endpoint: QuickBooksEndpoint, state: PageState): string {
  const base = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  if (state.index === 0) return `${base}/${qbQueryPath(endpoint)}`;
  const query = `${QB_QUERIES[endpoint]} STARTPOSITION ${state.taken + 1} MAXRESULTS ${QB_PAGE_SIZE}`;
  return `${base}/query?query=${encodeURIComponent(query)}`;
}

/** The auth state of one walk: re-resolvable after a 401. */
interface WalkAuth {
  authorize: Authorize;
  headers: Record<string, string>;
}

async function openAuth(authorize: Authorize): Promise<WalkAuth> {
  return { authorize, headers: { ...BASE_HEADERS, ...(await authorize()) } };
}

/**
 * One request, with retries. Throws only when the decision says stop trying.
 *
 * A 401 is not a transient failure to wait out, it is a credential to
 * re-resolve, so it consumes no attempt from the 429/5xx table and is allowed
 * exactly once per request. A second 401 means the grant is revoked rather than
 * expired, and no amount of refreshing fixes that.
 */
export interface QuickBooksPageOptions {
  endpoint: QuickBooksEndpoint;
  baseUrl: string;
  authorize: Authorize;
  state?: PageState;
  deps: RuntimeDeps;
  policy?: RetryPolicy;
  maxInlineWaitMs?: number;
  onRateLimitExceedsSlice?: (delayMs: number) => Error;
}

export interface QuickBooksPageResult {
  records: Record<string, unknown>[];
  nextState: PageState | null;
  retries: string[];
}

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
): Promise<Record<string, unknown>> {
  const send = deps.request ?? guardedRequest;
  let reauthorized = false;

  for (let attempt = 1; ;) {
    const response = await send(url, { headers: auth.headers });
    if (response.ok) return (await response.json()) as Record<string, unknown>;

    if (response.status === 401) {
      if (reauthorized) {
        throw new Error(
          "connector 'quickbooks' request failed: 401 again after re-authorizing once, so the " +
            'Intuit grant is revoked or expired and the workspace has to authorize the ' +
            'connection again',
        );
      }
      reauthorized = true;
      auth.headers = { ...BASE_HEADERS, ...(await auth.authorize()) };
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
      throw new Error(`QuickBooks request failed: ${response.status}, ${decision.reason}`);
    }
    retries.push(`${response.status} ${decision.reason}, waiting ${decision.delayMs}ms`);
    await deps.sleep(decision.delayMs);
    attempt += 1;
  }
}

/**
 * Fetch exactly one QuickBooks query page at `options.state` (`STARTPOSITION` /
 * `MAXRESULTS`) and return the raw records plus the next `PageState`.
 */
export async function fetchQuickBooksQueryPage(
  options: QuickBooksPageOptions,
): Promise<QuickBooksPageResult> {
  const endpointSpec = quickbooksSpec.endpoints[options.endpoint];
  if (!endpointSpec) throw new Error(`quickbooks spec has no endpoint '${options.endpoint}'`);
  const policy = options.policy ?? DEFAULT_RETRY;
  const auth = await openAuth(options.authorize);
  const retries: string[] = [];
  const state: PageState = options.state ?? { index: 0, taken: 0 };
  const body = await requestWithRetry(
    qbPageUrl(options.baseUrl, options.endpoint, state),
    auth,
    options.deps,
    policy,
    retries,
    {
      maxInlineWaitMs: options.maxInlineWaitMs,
      onRateLimitExceedsSlice: options.onRateLimitExceedsSlice,
    },
  );
  const records = extractItems(body, endpointSpec) as Record<string, unknown>[];
  const nextState = nextPage(endpointSpec.page, state, body, records.length, records);
  return { records, nextState, retries };
}

/**
 * One QuickBooks read that is not a paged query: the Change Data Capture feed.
 *
 * CDC answers ONE response carrying six entity lists keyed by name, which
 * `itemsPath` cannot address (the same shape that keeps Plaid's three-list sync
 * response out of the shared runtime), so it is not declared as an endpoint and
 * is not walked. It still gets the 429 rule and the single re-authorize, which
 * is the half of this retrofit it can have.
 */
export async function quickBooksJson(options: {
  url: string;
  authorize: Authorize;
  deps: RuntimeDeps;
  policy?: RetryPolicy;
}): Promise<{ body: Record<string, unknown>; retries: string[] }> {
  const retries: string[] = [];
  const auth = await openAuth(options.authorize);
  const body = await requestWithRetry(
    options.url,
    auth,
    options.deps,
    options.policy ?? DEFAULT_RETRY,
    retries,
  );
  return { body, retries };
}

/**
 * Walk one endpoint to the end, or to the page ceiling.
 *
 * The walk ends where `nextPage` says it does: on an empty page, or on a page
 * shorter than `MAXRESULTS`. Neither condition is decided here, which is the
 * point.
 */
export async function walkQuickBooksQuery(
  options: QuickBooksWalkOptions,
): Promise<QuickBooksWalkResult> {
  const endpointSpec = quickbooksSpec.endpoints[options.endpoint];
  if (!endpointSpec) throw new Error(`quickbooks spec has no endpoint '${options.endpoint}'`);

  const policy = options.policy ?? DEFAULT_RETRY;
  const maxPages = options.maxPages ?? MAX_PAGES;
  const auth = await openAuth(options.authorize);
  const retries: string[] = [];
  const records: Record<string, unknown>[] = [];

  let state: PageState | null = { index: 0, taken: 0 };
  let pages = 0;

  while (state) {
    if (pages >= maxPages) return { records, pages, truncated: true, retries };

    const body = await requestWithRetry(
      qbPageUrl(options.baseUrl, options.endpoint, state),
      auth,
      options.deps,
      policy,
      retries,
    );

    const items = extractItems(body, endpointSpec) as Record<string, unknown>[];
    records.push(...items);
    pages += 1;

    state = nextPage(endpointSpec.page, state, body, items.length);
  }

  return { records, pages, truncated: false, retries };
}

/**
 * One walk as sync-run warnings, so an incomplete sync never reports clean
 * success. Truncation and retries are surfaced, not swallowed.
 */
export function quickBooksWalkWarnings(
  label: string,
  walk: Pick<QuickBooksWalkResult, 'truncated' | 'pages' | 'retries'>,
): string[] {
  const warnings: string[] = [];
  if (walk.truncated) {
    warnings.push(
      `${label}: stopped at the page ceiling after ${walk.pages} pages with QuickBooks still ` +
        'offering more, so this sync is INCOMPLETE',
    );
  }
  if (walk.retries.length > 0) {
    warnings.push(
      `${label}: ${walk.retries.length} retried request(s): ${walk.retries.join('; ')}`,
    );
  }
  return warnings;
}
