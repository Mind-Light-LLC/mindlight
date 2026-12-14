/**
 * Time-of-day resolution for the Home briefing copy.
 *
 * WHY THIS IS SEPARATE FROM `MlScene`. `useMlScene` is deliberately two-valued
 * (`morning` | `evening`) because it drives the ambient PALETTE, and the daytime
 * paper and the gold evening are the only two looks that exist. `TodayHero` was
 * reading that same binary to choose its words, so the headline read "Evening"
 * from 17:00 all the way to 04:59 and read "Morning" at 3pm. There was no
 * afternoon anywhere in the product.
 *
 * The clock stays one clock; only the copy gets the finer resolution. The scene
 * keeps deciding how the page LOOKS, this decides what it SAYS.
 *
 * All of it reads local hours (`Date#getHours`), which in a browser is the
 * viewer's own timezone, so someone in Los Angeles and someone in Berlin each
 * get the greeting for their own morning without the server knowing anything
 * about either of them.
 *
 * This file previously also held `GREETING_POOL` / `getGreeting` / a random
 * variant picker. That was hardcoded English, and nothing imported it except its
 * own test: the live headline has read the i18n `greeting.*` keys since Home was
 * translated. It is deleted rather than left sitting next to the real path,
 * because two greeting implementations means the next person can pick the wrong
 * one and their tests still pass. `firstNameFrom` below is NOT part of that: it
 * is live, in `HomeView`.
 */

/** Local-hour buckets. Finer than the palette scene, coarser than the clock. */
export type GreetingBucket = 'morning' | 'midday' | 'afternoon' | 'evening' | 'lateNight';

/** The copy keys the Home i18n bundle carries for greeting, mood and lede closer. */
export type GreetingTimeKey = 'morning' | 'afternoon' | 'evening' | 'night';

/**
 * Map a local hour (0-23) to its greeting bucket.
 *  - morning:   5-10
 *  - midday:    11-13
 *  - afternoon: 14-16
 *  - evening:   17-20
 *  - lateNight: 21-4
 */
export function bucketForHour(hour: number): GreetingBucket {
  if (hour >= 5 && hour < 11) return 'morning';
  if (hour >= 11 && hour < 14) return 'midday';
  if (hour >= 14 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'lateNight';
}

/**
 * Collapse a bucket onto a copy key.
 *
 * `midday` folds into `afternoon` rather than earning its own line: "good
 * midday" is not something anyone says, and 11:00 to 14:00 reads as afternoon
 * in a greeting. `lateNight` becomes `night`, which is the word the copy uses.
 */
export function timeKeyForBucket(bucket: GreetingBucket): GreetingTimeKey {
  if (bucket === 'morning') return 'morning';
  if (bucket === 'midday' || bucket === 'afternoon') return 'afternoon';
  if (bucket === 'evening') return 'evening';
  return 'night';
}

/** The copy key for a local hour, in one call. */
export function greetingTimeKeyForHour(hour: number): GreetingTimeKey {
  return timeKeyForBucket(bucketForHour(hour));
}

/** Fallback used when no first name is available. */
export const GREETING_FALLBACK_NAME = 'there';

/** Extract the first name token from a full name; falls back to `there`. */
export function firstNameFrom(fullName: string | null | undefined): string {
  if (typeof fullName !== 'string') return GREETING_FALLBACK_NAME;
  const first = fullName.trim().split(/\s+/)[0];
  return first && first.length > 0 ? first : GREETING_FALLBACK_NAME;
}
