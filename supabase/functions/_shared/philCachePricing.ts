/**
 * Anthropic prompt-cache multipliers, in ONE place.
 *
 * WHY this is its own module: the write multiplier was a `1.25` literal in three
 * files (`philLlmTelemetry.estimateCostUsdCached`,
 * `philTokenUsage.computeBillablePhilTokenUsage`, and the prose in
 * `philLlmAnthropicChat`) while the deployed TTL moved to `1h` on 2026-08-25,
 * where Anthropic bills a write at 2x rather than 1.25x. So both meters
 * under-reported every cache write by 60% of its price, in the one direction a
 * cost meter must never be wrong: cheap.
 *
 * Measured on prod real-user traffic for August 2026: 720k written tokens
 * against 3,438k prompt tokens. At Sonnet's $3/MTok that is ~$1.62 of write
 * premium missing from a $6.08 recorded spend, a ~21% under-report.
 *
 * The read multiplier does NOT vary with TTL; only the write does.
 */

export type PhilCacheTtl = '5m' | '1h';

/** Cache reads bill at a tenth of the input rate, at either TTL. */
export const CACHE_READ_MULTIPLIER = 0.1;

/** Cache writes bill at 1.25x on the 5-minute cache, 2x on the 1-hour cache. */
export const CACHE_WRITE_MULTIPLIER_5M = 1.25;
export const CACHE_WRITE_MULTIPLIER_1H = 2;

/**
 * Cache TTL for both breakpoints. `1h` is the default; PHIL_ANTHROPIC_CACHE_TTL=5m
 * reverts to Anthropic's own default without a deploy. An unrecognized value
 * reads as the default rather than throwing, because a typo in an environment
 * variable must not take Phil down. The read is wrapped because these pricing
 * helpers are imported by tests that run without Deno environment permission.
 */
export function resolveCacheTtl(): PhilCacheTtl {
  try {
    const raw = (Deno.env.get('PHIL_ANTHROPIC_CACHE_TTL') ?? '').trim().toLowerCase();
    return raw === '5m' ? '5m' : '1h';
  } catch {
    return '1h';
  }
}

/**
 * What one cache-written prompt token costs, as a multiple of the input rate.
 * Pass `ttl` to price a historical row; omit it to price the live posture.
 */
export function cacheWriteMultiplier(ttl: PhilCacheTtl = resolveCacheTtl()): number {
  return ttl === '1h' ? CACHE_WRITE_MULTIPLIER_1H : CACHE_WRITE_MULTIPLIER_5M;
}

/**
 * Billed-equivalent prompt volume: what the prompt would have cost in fresh
 * input tokens. `promptTokens` is the TOTAL volume; reads and writes are subsets
 * of it, never additions (treating them as additive inflates the denominator and
 * understates the multiplier, which is the arithmetic error the 2026-08-04
 * measurement had to be redone to avoid).
 */
export function billedPromptEquivalent(args: {
  promptTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  ttl?: PhilCacheTtl;
}): number {
  const read = Math.max(0, args.cacheReadTokens);
  const write = Math.max(0, args.cacheWriteTokens);
  const uncached = Math.max(0, args.promptTokens - read - write);
  return uncached + write * cacheWriteMultiplier(args.ttl) + read * CACHE_READ_MULTIPLIER;
}
