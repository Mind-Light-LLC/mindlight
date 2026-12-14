/**
 * Retry backoff for phil_jobs (pure).
 *
 * Exponential from 30 seconds, capped at one hour, with up to 20% jitter so a
 * provider outage does not bring every retry back in the same minute. Returns
 * null when the attempt just made was the last one: the job then fails for good.
 * No `any`, no em dashes.
 */

export const BACKOFF_BASE_SECONDS = 30;
export const BACKOFF_CAP_SECONDS = 3600;

/**
 * @param attempt the attempt that just failed, 1-based (phil_jobs.attempts after claim)
 * @param maxAttempts phil_jobs.max_attempts
 * @param random a [0, 1) source; injected so tests are deterministic
 */
export function retryDelaySeconds(
  attempt: number,
  maxAttempts: number,
  random: () => number = Math.random,
): number | null {
  if (!Number.isFinite(attempt) || attempt < 1) return BACKOFF_BASE_SECONDS;
  if (attempt >= maxAttempts) return null;
  const exp = Math.min(BACKOFF_BASE_SECONDS * 2 ** (attempt - 1), BACKOFF_CAP_SECONDS);
  const jitter = Math.floor(exp * 0.2 * Math.min(Math.max(random(), 0), 0.999));
  return Math.min(exp + jitter, BACKOFF_CAP_SECONDS);
}
