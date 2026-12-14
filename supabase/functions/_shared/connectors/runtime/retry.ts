/**
 * What to do about a response that is not a success, as a pure decision.
 *
 * ── Why this exists ──────────────────────────────────────────────────────────
 *
 * Measured 2026-08-27 across all fourteen adapter files: **not one of them
 * mentions 429, `Retry-After`, or any backoff at all.** Every connector we have
 * treats a rate limit as a hard failure, so a large org's first full sync is the
 * exact workload most likely to trip one and least likely to survive it.
 *
 * The decision is separated from the sleeping so it can be tested without a
 * clock. `decideRetry` returns how long to wait and why; the runtime does the
 * waiting. A test asserts that a 429 carrying `Retry-After: 30` waits thirty
 * seconds and not the backoff curve, which is the case a hand-rolled
 * `setTimeout(1000)` gets wrong in the direction the vendor cares about.
 */

/** Non-success responses worth trying again. 5xx is transient; 4xx is not. */
const RETRYABLE_STATUS = new Set([408, 425, 429, 500, 502, 503, 504]);

export interface RetryDecision {
  retry: boolean;
  /** Milliseconds to wait before the next attempt. */
  delayMs: number;
  /** Why, in a form worth putting in a log line. */
  reason: string;
}

export interface RetryPolicy {
  maxAttempts: number;
  baseDelayMs: number;
  maxDelayMs: number;
}

export const DEFAULT_RETRY: RetryPolicy = {
  maxAttempts: 5,
  baseDelayMs: 500,
  maxDelayMs: 60_000,
};

/**
 * Parse `Retry-After`, which is either seconds or an HTTP date.
 *
 * Returns undefined for an absent or unreadable header rather than guessing.
 * `nowMs` is passed in so the date branch is testable; a runtime that read the
 * clock here would make its own test depend on wall time.
 */
export function parseRetryAfter(header: string | null, nowMs: number): number | undefined {
  if (!header) return undefined;
  const trimmed = header.trim();
  if (/^\d+$/.test(trimmed)) return Number(trimmed) * 1000;
  const at = Date.parse(trimmed);
  if (Number.isNaN(at)) return undefined;
  return Math.max(0, at - nowMs);
}

/**
 * Whether to try again, and after how long.
 *
 * A vendor's own `Retry-After` ALWAYS wins over our curve, including when it is
 * longer than `maxDelayMs`: the header is the vendor telling us when they will
 * serve us again, and ignoring it to honour our own ceiling is how a client gets
 * itself banned rather than throttled. Our ceiling caps the exponential curve,
 * which is the part we invented.
 */
export function decideRetry({
  status,
  attempt,
  retryAfter,
  policy = DEFAULT_RETRY,
}: {
  status: number;
  /** 1 for the first attempt. */
  attempt: number;
  retryAfter?: number;
  policy?: RetryPolicy;
}): RetryDecision {
  if (status >= 200 && status < 300) {
    return { retry: false, delayMs: 0, reason: 'ok' };
  }
  if (!RETRYABLE_STATUS.has(status)) {
    return { retry: false, delayMs: 0, reason: `status ${status} is not retryable` };
  }
  if (attempt >= policy.maxAttempts) {
    return { retry: false, delayMs: 0, reason: `gave up after ${attempt} attempts on ${status}` };
  }
  if (retryAfter !== undefined) {
    return { retry: true, delayMs: retryAfter, reason: `honouring Retry-After on ${status}` };
  }
  const backoff = Math.min(policy.baseDelayMs * 2 ** (attempt - 1), policy.maxDelayMs);
  return { retry: true, delayMs: backoff, reason: `backoff attempt ${attempt} on ${status}` };
}
