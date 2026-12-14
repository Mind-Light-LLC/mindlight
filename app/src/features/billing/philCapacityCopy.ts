/**
 * Phil's monthly allowance, expressed in a unit a nonprofit director can act on.
 *
 * WHY: the allowance is real and enforced, and until now the workspace read it as
 * `1.2M / 6M tokens used this month` plus a prompt/completion split. That is accurate and
 * unusable. Nobody running a food bank can convert a token into a decision about whether
 * to ask Phil one more question this week, so the number was transparency in a unit that
 * carried none. `PRICING_MODEL.md` allows the enforced numbers in Settings > Billing as
 * operational transparency for admins; it does not require them to be unreadable.
 *
 * THE SPLIT THIS MODULE KEEPS. What already happened is COUNTED and what has not happened
 * yet is ESTIMATED, and the copy never blurs the two:
 *
 *   used      `phil_monthly_request_count`, an exact recorded turn count
 *   remaining tokens remaining divided by a measured average, rounded, prefixed "about"
 *
 * Presenting an estimate with the same confidence as a count is how a meter loses trust
 * the first time someone gets 30 more answers out of a "24 left".
 *
 * WHAT IS NEVER SAID HERE. No dollars (that is `monthly_cost_cap_usd`, which is margin and
 * belongs to staff ops), no model names, and no routing. Those are the internal half of the
 * pricing model and this module renders a customer surface.
 */

/**
 * Billable tokens one conversation with Phil costs, on average.
 *
 * MEASURED, not chosen: 14,956 over 118 real-user turns in August 2026, from
 * `phil_llm_calls` grouped by `correlation_id`, with the monitor probe excluded and cache
 * writes priced at 1.25x (the 5-minute TTL restored to production on 2026-09-01). Rounded
 * UP to 15,000, which is the conservative direction for a remaining-balance estimate: it
 * under-promises, so the meter is more likely to be pleasantly wrong than to strand
 * someone who was told they had ten conversations left.
 *
 * This is a `ration` under `.claude/rules/model-dependence.md` and is declared in
 * `scripts/audit/shim_registry.json`. It decays: a prompt diet, a model change, or a
 * different cache posture all move it, and every one of those makes this number
 * quietly wrong rather than loudly broken. Re-measure with the query in
 * `docs/engineering/PHIL_COST_LEVERS.md` before trusting it after any of them.
 */
export const BILLABLE_TOKENS_PER_CONVERSATION = 15_000;

/**
 * Round a conversation estimate to a granularity that reads as an estimate.
 *
 * "About 237 conversations left" claims a precision the arithmetic does not have; the
 * input is an average over a turn count that varies by a factor of three. Small numbers
 * stay exact because that is when the reader is actually counting.
 */
export function roundConversations(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const n = Math.floor(value);
  if (n < 20) return n;
  if (n < 100) return Math.round(n / 5) * 5;
  if (n < 1_000) return Math.round(n / 10) * 10;
  return Math.round(n / 100) * 100;
}

/** Conversations a token balance is worth, rounded for display. Null when there is no cap. */
export function conversationsFromTokens(tokens: number | null | undefined): number | null {
  if (typeof tokens !== 'number' || !Number.isFinite(tokens)) return null;
  return roundConversations(tokens / BILLABLE_TOKENS_PER_CONVERSATION);
}

/**
 * The date the monthly allowance resets, as the workspace should read it.
 *
 * The cap is keyed to `date_trunc('month', timezone('utc', now()))` in
 * `claim_agent_credit`, so the reset is the first of the next month in UTC. Formatted in
 * UTC deliberately: a workspace in Los Angeles reading a date derived from its own
 * midnight would see the reset land a day early on the last day of some months, and being
 * wrong about when Phil comes back is worse than being timezone-naive about it.
 */
export function monthlyResetLabel(now: Date = new Date()): string {
  const reset = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(reset);
}

/**
 * The headline on the capacity row: what is LEFT, as an estimate.
 *
 * Returns null when the workspace has no monthly cap, so the caller keeps its own
 * "No monthly cap" copy rather than this module inventing a second phrasing for it.
 */
export function formatConversationsRemaining(args: {
  tokensRemaining: number | null | undefined;
  tokenCap: number | null | undefined;
  now?: Date;
}): string | null {
  const cap = typeof args.tokenCap === 'number' ? args.tokenCap : 0;
  if (!Number.isFinite(cap) || cap <= 0) return null;
  const left = conversationsFromTokens(args.tokensRemaining);
  if (left === null) return null;
  if (left <= 0) return `None left until ${monthlyResetLabel(args.now)}`;
  return `About ${left.toLocaleString('en-US')} conversation${left === 1 ? '' : 's'} left`;
}

/**
 * The line under the meter: when it resets, and what has actually been used.
 *
 * `requestCount` is the recorded turn count and is stated without hedging, because it is
 * a count. Nothing here is derived from the average above.
 */
export function formatCapacityDetail(args: {
  requestCount: number | null | undefined;
  now?: Date;
}): string {
  const used =
    typeof args.requestCount === 'number' && Number.isFinite(args.requestCount)
      ? Math.max(0, Math.floor(args.requestCount))
      : 0;
  const resets = `Resets ${monthlyResetLabel(args.now)}.`;
  if (used === 0) return `${resets} No conversations with Phil yet this month.`;
  return `${resets} ${used.toLocaleString('en-US')} conversation${used === 1 ? '' : 's'} so far this month.`;
}

/**
 * Percent remaining, for the label beside the meter.
 *
 * Whole numbers. The previous copy rendered `80.00% left`, and two decimal places on a
 * figure derived from an estimate is the same false precision this module exists to
 * remove, one line further down the card.
 */
export function formatPercentRemainingWhole(value: number | null | undefined): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return `${Math.round(Math.max(0, Math.min(100, value)))}% left`;
}
