/**
 * Default row bounds for every PostgREST read that goes through ApiClient.
 *
 * WHY. 72 of the 110 files in `src/` that build a Supabase select carry no
 * `.limit()` and no `.range()`, so they ask for the whole table and the browser
 * keeps whatever comes back. At current org sizes that is invisible. The first
 * customer with 40,000 donation rows discovers it on the finance tab, in the
 * browser, and the no-throw contract on `ApiClient` means a caller who skips
 * `error` destructuring sees an empty list rather than a failure.
 *
 * WHAT THIS DOES NOT DO, deliberately. It does not cap at a small page size.
 * Fifteen call sites sum the rows they fetch to produce a figure a human reads
 * as money (revenue totals, donor counts, grant allocations). A silent cap at 50
 * would make those numbers WRONG rather than slow, with no error anywhere, which
 * is a far worse failure than the one being fixed. So the default is high
 * (`DEFAULT_MAX_ROWS`), the caller is told when it bit (`hasMore`), and the
 * console says so loudly in dev. Nothing runs away; nothing truncates quietly.
 *
 * THE OPT-OUT IS A SENTENCE, NOT A FLAG. `{ unbounded: 'why' }` requires a
 * reason string, because the reason is what the next reader checks the call
 * against. A bare boolean would be a flag people copy; a sentence is one they
 * have to mean.
 *
 * ALSO FIXED HERE. `ApiClient.list` computed its range as
 * `.range(offset, offset + (options.limit || 10) - 1)`, so an offset supplied
 * WITHOUT a limit silently paged by ten. Every bound now resolves to a real
 * number before it reaches `.range()`, so that combination cannot arise.
 */

/**
 * The default ceiling on an unbounded read. High enough that no honest screen
 * hits it (the largest real list in the product is a donor export), low enough
 * that a runaway query fails fast instead of pulling a table into a tab.
 */
export const DEFAULT_MAX_ROWS = 1000;

/** Hard ceiling on an explicit `limit`. Past this, ask for `unbounded`. */
export const MAX_EXPLICIT_ROWS = 10_000;

/** Options a caller may pass that affect bounding. */
export interface BoundOptions {
  limit?: number;
  offset?: number;
  /**
   * Opt out of bounding entirely. MUST be a non-empty reason, not `true`:
   * the string is the justification a reviewer reads. Use for genuine
   * whole-table reads (a CSV export, a backfill, a map viewport already
   * constrained by a bbox filter).
   */
  unbounded?: string;
}

/** The resolved bound a query is actually built with. */
export interface ResolvedBound {
  /** Rows the caller asked for, or the default. Null only when unbounded. */
  limit: number | null;
  offset: number;
  /** Set when `unbounded` was supplied, carrying the caller's reason. */
  unboundedReason: string | null;
  /** True when the caller named no limit and the default was supplied. */
  defaulted: boolean;
}

/**
 * Resolve what bound a read should carry.
 *
 * Throws on a malformed request rather than guessing, because every wrong guess
 * here silently changes how much data a screen shows.
 */
export function resolveBound(options: BoundOptions = {}): ResolvedBound {
  const { limit, offset, unbounded } = options;

  if (unbounded !== undefined) {
    if (typeof unbounded !== 'string' || unbounded.trim().length === 0) {
      throw new TypeError(
        'unbounded must be a non-empty reason string, for example ' +
          "{ unbounded: 'CSV export, the whole table is the point' }",
      );
    }
    if (limit !== undefined) {
      throw new TypeError('pass either limit or unbounded, not both');
    }
    return {
      limit: null,
      offset: normalizeOffset(offset),
      unboundedReason: unbounded.trim(),
      defaulted: false,
    };
  }

  if (limit === undefined) {
    return {
      limit: DEFAULT_MAX_ROWS,
      offset: normalizeOffset(offset),
      unboundedReason: null,
      defaulted: true,
    };
  }

  if (!Number.isInteger(limit) || limit <= 0) {
    throw new TypeError(`limit must be a positive integer, received ${String(limit)}`);
  }
  if (limit > MAX_EXPLICIT_ROWS) {
    throw new RangeError(
      `limit ${limit} exceeds MAX_EXPLICIT_ROWS (${MAX_EXPLICIT_ROWS}). ` +
        'Page the read, or pass { unbounded: "<reason>" } if the whole table is genuinely needed.',
    );
  }
  return { limit, offset: normalizeOffset(offset), unboundedReason: null, defaulted: false };
}

function normalizeOffset(offset: number | undefined): number {
  if (offset === undefined) return 0;
  if (!Number.isInteger(offset) || offset < 0) {
    throw new TypeError(`offset must be a non-negative integer, received ${String(offset)}`);
  }
  return offset;
}

/**
 * How many rows to actually request.
 *
 * One MORE than the bound, so a full page can be distinguished from a page that
 * happens to end exactly on the boundary. The extra row is trimmed before the
 * caller ever sees it; it exists only to answer `hasMore` without paying for a
 * separate `count` query.
 */
export function probeSize(bound: ResolvedBound): number | null {
  return bound.limit === null ? null : bound.limit + 1;
}

/** Result of trimming a probe read back to its bound. */
export interface TrimmedRows<T> {
  rows: T[];
  hasMore: boolean;
}

/** Trim the probe row off, and report whether it was there. */
export function trimToBound<T>(rows: T[], bound: ResolvedBound): TrimmedRows<T> {
  if (bound.limit === null) return { rows, hasMore: false };
  if (rows.length > bound.limit) return { rows: rows.slice(0, bound.limit), hasMore: true };
  return { rows, hasMore: false };
}

/**
 * The message shown when a defaulted bound actually bit.
 *
 * Returns null when there is nothing to say, so the caller can `if (msg)`
 * without reproducing the conditions. Only fires for a DEFAULTED bound: a
 * caller who asked for 20 rows and got 20 wanted exactly that and does not need
 * telling.
 */
export function overflowWarning(
  table: string,
  bound: ResolvedBound,
  hasMore: boolean,
): string | null {
  if (!hasMore || !bound.defaulted) return null;
  return (
    `[api] "${table}" returned more than the default ${DEFAULT_MAX_ROWS}-row bound and was truncated. ` +
    'Any total computed from this result is now WRONG. Pass an explicit limit and page, ' +
    'or pass { unbounded: "<reason>" } if the whole table is genuinely needed.'
  );
}

/**
 * Emit the overflow warning. Separated from `overflowWarning` so the message is
 * testable without capturing console, and so this is the single place the
 * dev-only condition lives.
 */
export function warnOnOverflow(table: string, bound: ResolvedBound, hasMore: boolean): void {
  const message = overflowWarning(table, bound, hasMore);
  if (!message) return;
  // Truncation that silently changes a money figure is worth saying in prod too,
  // so this is not gated on DEV. It fires at most once per overflowing read.
  console.warn(message);
}
