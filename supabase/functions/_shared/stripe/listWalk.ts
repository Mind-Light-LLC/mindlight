/**
 * Walk any Stripe SDK list endpoint to completion instead of sampling one page.
 *
 * ── Why this exists ──────────────────────────────────────────────────────────
 *
 * The connector readiness audit (scripts/audit/connector_readiness.mjs) graded
 * Stripe LOSSY on 2026-08-31: the only Stripe list read in the product,
 * `stripe.payouts.list({ limit: 20 })` in stripe-api's `list-payouts`, never
 * looked at `has_more`, so a busy account's payout history quietly stopped at
 * twenty rows and a short list looked exactly like a complete one. Nothing in
 * that 1,376-line function handled a 429 either.
 *
 * Stripe stays on the official SDK rather than the generic connector runtime's
 * `fetchAll` (the SDK owns auth, idempotency and the `stripeAccount` header),
 * so this module is the SDK-shaped twin of that runtime: it walks Stripe's
 * `has_more` + `starting_after` cursor and reuses the runtime's PURE retry
 * decisions (`decideRetry` / `parseRetryAfter` in ../connectors/runtime/retry.ts)
 * so the 429 policy is written once. The vendor's Retry-After always wins over
 * our backoff curve; non-retryable statuses rethrow untouched.
 *
 * Truncation is REPORTED, never swallowed: hitting `maxPages` with `has_more`
 * still set returns `truncated: true` so the caller can tell the user the list
 * is partial, which is the difference between a bounded walk and the bug this
 * replaces. Sleeping is injected so the tests need no clock
 * (tests/stripe-list-walk.test.ts).
 */
import {
  DEFAULT_RETRY,
  decideRetry,
  parseRetryAfter,
  type RetryPolicy,
} from '../connectors/runtime/retry.ts';

/** One page as every Stripe SDK list method returns it. */
export interface StripeListPage<T> {
  data: T[];
  has_more: boolean;
}

/** The cursor params this walker feeds a Stripe SDK list method. */
export interface StripeListParams {
  limit: number;
  starting_after?: string;
}

export interface StripeListWalk<T> {
  items: T[];
  /** Pages actually fetched (successful responses, not attempts). */
  pages: number;
  /** True when `maxPages` was reached with `has_more` still set. */
  truncated: boolean;
  /** Failed attempts that were retried, across the whole walk. */
  retries: number;
}

/** Stripe's own per-page maximum. */
export const DEFAULT_PAGE_SIZE = 100;

/**
 * Ceiling on pages per walk. With the default page size that is 10,000 records,
 * far beyond any current payout history; reaching it reports `truncated: true`
 * rather than a silently complete-looking list.
 */
export const DEFAULT_MAX_PAGES = 100;

/** `statusCode` as stripe-node attaches it to its errors, or undefined. */
function statusOf(err: unknown): number | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const status = (err as { statusCode?: unknown }).statusCode;
  return typeof status === 'number' ? status : undefined;
}

/** The Retry-After response header off a stripe-node error, if present. */
function retryAfterHeaderOf(err: unknown): string | null {
  if (typeof err !== 'object' || err === null) return null;
  const headers = (err as { headers?: unknown }).headers;
  if (typeof headers !== 'object' || headers === null) return null;
  const record = headers as Record<string, unknown>;
  const value = record['retry-after'] ?? record['Retry-After'];
  return typeof value === 'string' ? value : null;
}

export interface StripeSinglePageResult<T> {
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
  retries: number;
}

/**
 * Fetch exactly one Stripe list page from `startingAfter` (`last_item_id`
 * checkpointing), honoring `Retry-After` on 429 and surfacing delayed worker
 * slice retries when `maxInlineWaitMs` is exceeded.
 */
export async function fetchStripeListPage<T extends { id: string }>({
  list,
  startingAfter,
  pageSize = DEFAULT_PAGE_SIZE,
  policy = DEFAULT_RETRY,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
  maxInlineWaitMs,
  onRateLimitExceedsSlice,
}: {
  list: (params: StripeListParams) => Promise<StripeListPage<T>>;
  startingAfter?: string;
  pageSize?: number;
  policy?: RetryPolicy;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
  onRateLimitExceedsSlice?: (delayMs: number) => Error;
}): Promise<StripeSinglePageResult<T>> {
  const params: StripeListParams = startingAfter
    ? { limit: pageSize, starting_after: startingAfter }
    : { limit: pageSize };
  let retries = 0;
  let page: StripeListPage<T>;
  for (let attempt = 1; ; attempt++) {
    try {
      page = await list(params);
      break;
    } catch (err) {
      const status = statusOf(err);
      if (status === undefined) throw err;
      const retryAfter = parseRetryAfter(retryAfterHeaderOf(err), now());
      const decision = decideRetry({ status, attempt, retryAfter, policy });
      const waitMs = retryAfter ?? decision.delayMs;
      if (
        status === 429 &&
        maxInlineWaitMs !== undefined &&
        onRateLimitExceedsSlice &&
        waitMs > maxInlineWaitMs
      ) {
        throw onRateLimitExceedsSlice(waitMs);
      }
      if (!decision.retry) throw err;
      retries += 1;
      await sleep(decision.delayMs);
    }
  }
  const last = page.data[page.data.length - 1];
  const nextCursor = page.has_more && last?.id ? last.id : null;
  return {
    items: page.data,
    hasMore: page.has_more,
    nextCursor,
    retries,
  };
}

/**
 * Fetch every item behind a Stripe list method, retrying transient failures.
 *
 * `list` is any `(params) => stripe.<resource>.list(params, opts)` closure; the
 * per-account option and any filters live in the closure, the cursor mechanics
 * live here. Errors without a numeric `statusCode`, and statuses `decideRetry`
 * refuses (every non-transient 4xx, exhausted attempts), rethrow to the caller.
 */
export async function walkStripeList<T extends { id: string }>({
  list,
  pageSize = DEFAULT_PAGE_SIZE,
  maxPages = DEFAULT_MAX_PAGES,
  policy = DEFAULT_RETRY,
  sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  now = () => Date.now(),
}: {
  list: (params: StripeListParams) => Promise<StripeListPage<T>>;
  pageSize?: number;
  maxPages?: number;
  policy?: RetryPolicy;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}): Promise<StripeListWalk<T>> {
  const items: T[] = [];
  let pages = 0;
  let retries = 0;
  let startingAfter: string | undefined;

  while (true) {
    const params: StripeListParams = startingAfter
      ? { limit: pageSize, starting_after: startingAfter }
      : { limit: pageSize };

    let page: StripeListPage<T>;
    for (let attempt = 1; ; attempt++) {
      try {
        page = await list(params);
        break;
      } catch (err) {
        const status = statusOf(err);
        if (status === undefined) throw err;
        const retryAfter = parseRetryAfter(retryAfterHeaderOf(err), now());
        const decision = decideRetry({ status, attempt, retryAfter, policy });
        if (!decision.retry) throw err;
        retries += 1;
        await sleep(decision.delayMs);
      }
    }

    pages += 1;
    items.push(...page.data);

    if (!page.has_more) return { items, pages, truncated: false, retries };
    if (pages >= maxPages) return { items, pages, truncated: true, retries };

    const last = page.data[page.data.length - 1];
    // `has_more` with an empty page leaves no cursor to continue from. A vendor
    // response that broken must surface as an incomplete walk, not a spin.
    if (last === undefined) return { items, pages, truncated: true, retries };
    startingAfter = last.id;
  }
}
