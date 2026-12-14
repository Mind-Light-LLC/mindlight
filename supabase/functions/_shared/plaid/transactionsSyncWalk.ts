/**
 * Walk Plaid's `/transactions/sync` delta feed to completion, politely.
 *
 * ── Why this is not `connectors/runtime/restApiKey.ts` ───────────────────────
 *
 * Every `rest_api_key` connector is walked by `fetchAll`, which builds a GET
 * with query parameters and hands back one flat list. Four properties of
 * `/transactions/sync` each break that on their own, and together they make
 * Plaid a connector that owns its transport in the same way Stripe does:
 *
 *   1. The cursor rides in a POST JSON BODY (`{ cursor }`), not a query string.
 *   2. So do the credentials: `client_id`, `secret` and `access_token` are body
 *      fields. `ConnectorAuth` describes how a credential becomes a HEADER and
 *      deliberately has no body style, because a runtime that assembles secrets
 *      into a JSON payload is a different custody question from one that sets a
 *      header it was handed.
 *   3. The response is not a list. It is THREE lists plus a deletion
 *      instruction: `added`, `modified`, `removed`. `itemsPath` names one array,
 *      and `FetchAllResult.records` has nowhere to put "these ids are void now".
 *   4. The cursor persists ACROSS runs. `fetchAll`'s checkpoint is a `PageState`
 *      describing a position inside one walk; Plaid's `next_cursor` is a
 *      durable watermark stored on the connector row between syncs, which is
 *      what makes every Plaid sync incremental whatever it is called.
 *
 * Faking any of that in a `PageSpec` would have been a lie a reviewer cannot
 * see, which is the failure the whole spec contract exists to prevent. So this
 * module is the Plaid-shaped twin of `../stripe/listWalk.ts`: the cursor
 * mechanics and the ceilings live here, and the retry POLICY is the shared pure
 * decision from `../connectors/runtime/retry.ts`, so the 429 rule is written
 * once for every connector including this one.
 *
 * ── What it fixes ────────────────────────────────────────────────────────────
 *
 * The loop this replaces (`PlaidAdapter.fullSync`, and its twin in
 * `transactionSync.ts`) had two silent failures. It treated ANY non-2xx as a
 * hard error with no backoff, so a rate limit on page three abandoned the sync
 * mid-walk; and it stopped at ten thousand records with a bare
 * `hasMore = false`, then reported success. A partial sync that reports success
 * is indistinguishable from a complete one on screen. Both conditions are now
 * REPORTED: `truncated` says the feed still had more, and `retries` carries one
 * line per retried request into the sync run.
 *
 * ── Why the request is a caller's closure ────────────────────────────────────
 *
 * `requestPage` takes a cursor and returns a `Response`. Credentials, the
 * environment's base URL and the `options` bag stay in the caller's closure and
 * never reach this module, exactly as `walkStripeList` keeps the per-account
 * header in its own. That also makes the walk testable with a stub instead of a
 * network, which is the point: every case below used to be a production
 * incident and is now a unit test.
 */
import {
  DEFAULT_RETRY,
  decideRetry,
  parseRetryAfter,
  type RetryPolicy,
} from '../connectors/runtime/retry.ts';

/** One `/transactions/sync` response, in the fields this walk reads. */
export interface PlaidSyncPage {
  added: unknown[];
  modified: unknown[];
  removed: unknown[];
  nextCursor: string;
  hasMore: boolean;
}

export interface PlaidSyncWalkResult {
  /** Successful responses consumed, not attempts. */
  pages: number;
  /** The watermark to store. Resumes exactly where this walk stopped. */
  cursor: string;
  /**
   * True when the walk stopped with Plaid still offering more: a ceiling was
   * reached, or the feed claimed another page and named no cursor to fetch it
   * with. Never swallowed, because an incomplete sync reporting success is the
   * bug this module exists to end.
   */
  truncated: boolean;
  /** Why it stopped early, in a sentence worth putting in front of a user. */
  truncationReason?: string;
  added: number;
  modified: number;
  removed: number;
  /** One line per retried request, for the sync log. */
  retries: string[];
}

/**
 * A Plaid error the walk gave up on, with the vendor's own code attached.
 *
 * The code is what the caller needs: `ITEM_LOGIN_REQUIRED` means the bank login
 * expired and the org must re-link, which is a different thing to tell somebody
 * than "sync failed". Carrying it on the error keeps that decision with the
 * caller instead of forcing this module to know about connection rows.
 */
export class PlaidSyncError extends Error {
  readonly status: number;
  readonly errorCode: string | null;

  constructor(message: string, status: number, errorCode: string | null) {
    super(message);
    this.name = 'PlaidSyncError';
    this.status = status;
    this.errorCode = errorCode;
  }
}

/**
 * Ceiling on pages per walk. Plaid returns up to 500 transactions per page, so
 * this is a quarter of a million records before the ceiling is even in sight.
 */
export const DEFAULT_MAX_PAGES = 500;

/**
 * Ceiling on records per walk, carried over from the loop this replaces so the
 * memory and runtime behaviour of a sync does not change in this cell. What
 * changes is that reaching it is now reported rather than reported as success.
 */
export const DEFAULT_MAX_RECORDS = 10_000;

export interface PlaidSyncWalkOptions {
  /**
   * POST one page. The cursor is passed in; credentials, base URL and options
   * live in the caller's closure and never reach this module.
   *
   * An empty string means "the beginning of the feed", which is what Plaid
   * expects on a first sync (the field is omitted rather than sent empty; that
   * is the caller's business too).
   */
  requestPage: (cursor: string) => Promise<Response>;
  /**
   * Persist one page. Called once per successful response, BEFORE the walk
   * moves on, so a walk that is cut short by a ceiling has already written
   * everything it read. Buffering a quarter of a million transactions to write
   * them at the end would be the other way to lose them.
   */
  onPage: (page: PlaidSyncPage) => Promise<void>;
  /** The stored watermark to resume from, or '' for the whole feed. */
  cursor?: string;
  maxPages?: number;
  maxRecords?: number;
  policy?: RetryPolicy;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
}

/** The three lists off a raw response, defaulted so a sparse page is not a crash. */
function readPage(body: Record<string, unknown>): PlaidSyncPage {
  const list = (key: string): unknown[] =>
    Array.isArray(body[key]) ? (body[key] as unknown[]) : [];
  return {
    added: list('added'),
    modified: list('modified'),
    removed: list('removed'),
    nextCursor: typeof body.next_cursor === 'string' ? body.next_cursor : '',
    hasMore: body.has_more === true,
  };
}

/** A field off an error body, when the body parsed at all. */
function stringField(body: Record<string, unknown> | null, key: string): string | null {
  const value = body?.[key];
  return typeof value === 'string' && value ? value : null;
}

/**
 * One request, retried while `decideRetry` says to.
 *
 * A 429 honours Plaid's `Retry-After` when they send one and backs off on our
 * own curve when they do not; 5xx backs off; every other non-2xx throws
 * immediately carrying Plaid's `error_code`, because retrying an
 * `ITEM_LOGIN_REQUIRED` five times just delays telling the org to re-link.
 */
export interface PlaidSyncSinglePageOptions {
  requestPage: (cursor: string) => Promise<Response>;
  cursor?: string;
  policy?: RetryPolicy;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  maxInlineWaitMs?: number;
  onRateLimitExceedsSlice?: (delayMs: number) => Error;
}

export interface PlaidSyncSinglePageResult {
  page: PlaidSyncPage;
  retries: string[];
}

async function requestWithRetry(
  cursor: string,
  options: Required<Pick<PlaidSyncWalkOptions, 'requestPage' | 'sleep' | 'now'>> & {
    policy: RetryPolicy;
    maxInlineWaitMs?: number;
    onRateLimitExceedsSlice?: (delayMs: number) => Error;
  },
  retries: string[],
): Promise<Record<string, unknown>> {
  for (let attempt = 1; ; attempt += 1) {
    const response = await options.requestPage(cursor);
    const body = (await response.json().catch(() => null)) as Record<string, unknown> | null;

    if (response.ok) return body ?? {};

    const retryAfter = parseRetryAfter(response.headers.get('Retry-After'), options.now());
    const decision = decideRetry({
      status: response.status,
      attempt,
      retryAfter,
      policy: options.policy,
    });
    const waitMs = retryAfter ?? decision.delayMs;
    if (
      response.status === 429 &&
      options.maxInlineWaitMs !== undefined &&
      options.onRateLimitExceedsSlice &&
      waitMs > options.maxInlineWaitMs
    ) {
      throw options.onRateLimitExceedsSlice(waitMs);
    }

    if (!decision.retry) {
      const code = stringField(body, 'error_code');
      const message = stringField(body, 'error_message') ?? 'Plaid transaction sync failed';
      throw new PlaidSyncError(
        `${message} (HTTP ${response.status}, ${decision.reason})`,
        response.status,
        code,
      );
    }

    retries.push(`${response.status} ${decision.reason}, waiting ${decision.delayMs}ms`);
    await options.sleep(decision.delayMs);
  }
}

/**
 * Fetch exactly one `/transactions/sync` page from `options.cursor`, applying
 * the shared 429 `Retry-After` and transient 5xx policy.
 */
export async function fetchPlaidTransactionsSyncPage(
  options: PlaidSyncSinglePageOptions,
): Promise<PlaidSyncSinglePageResult> {
  const retries: string[] = [];
  const raw = await requestWithRetry(
    options.cursor ?? '',
    {
      requestPage: options.requestPage,
      sleep: options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))),
      now: options.now ?? (() => Date.now()),
      policy: options.policy ?? DEFAULT_RETRY,
      maxInlineWaitMs: options.maxInlineWaitMs,
      onRateLimitExceedsSlice: options.onRateLimitExceedsSlice,
    },
    retries,
  );
  return { page: readPage(raw), retries };
}

/**
 * Walk the delta feed from `cursor` to the end, or to a ceiling.
 *
 * Returns the watermark to store in every case, including a truncated one: the
 * next run resumes from exactly where this one stopped, so a ceiling costs a
 * second sync rather than a hole in the ledger.
 */
export async function walkPlaidTransactionsSync(
  options: PlaidSyncWalkOptions,
): Promise<PlaidSyncWalkResult> {
  const maxPages = options.maxPages ?? DEFAULT_MAX_PAGES;
  const maxRecords = options.maxRecords ?? DEFAULT_MAX_RECORDS;
  const request = {
    requestPage: options.requestPage,
    sleep: options.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms))),
    now: options.now ?? (() => Date.now()),
    policy: options.policy ?? DEFAULT_RETRY,
  };

  const retries: string[] = [];
  let cursor = options.cursor ?? '';
  let pages = 0;
  let added = 0;
  let modified = 0;
  let removed = 0;

  const done = (truncationReason?: string): PlaidSyncWalkResult => ({
    pages,
    cursor,
    truncated: truncationReason !== undefined,
    truncationReason,
    added,
    modified,
    removed,
    retries,
  });

  while (true) {
    const page = readPage(await requestWithRetry(cursor, request, retries));
    await options.onPage(page);

    pages += 1;
    added += page.added.length;
    modified += page.modified.length;
    removed += page.removed.length;

    // The watermark advances only after the page is persisted, so a throw in
    // `onPage` leaves the stored cursor pointing at work still to do.
    if (page.nextCursor) cursor = page.nextCursor;

    if (!page.hasMore) return done();

    // Plaid says there is more and named nothing to fetch it with. Spinning on
    // the same cursor would hammer them forever, and returning quietly would
    // report a prefix as a complete sync.
    if (!page.nextCursor) {
      return done(
        'Plaid reported more transactions but returned no next cursor, so the walk could not continue',
      );
    }
    if (pages >= maxPages) {
      return done(
        `stopped at the ${maxPages}-page ceiling with Plaid still offering more; ` +
          'the next sync resumes from the stored cursor',
      );
    }
    if (added + modified + removed >= maxRecords) {
      return done(
        `stopped after ${added + modified + removed} records (ceiling ${maxRecords}) with Plaid ` +
          'still offering more; the next sync resumes from the stored cursor',
      );
    }
  }
}
