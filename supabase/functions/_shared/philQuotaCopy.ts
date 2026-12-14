/**
 * What Phil says when the workspace has no allowance left (Edge / Deno runtime).
 *
 * WHAT THIS REPLACES, and why it was not good enough:
 *
 *   "You have reached your workspace AI usage limit for now. It will reset soon."
 *
 * Three problems, in rising order of cost. It does not say WHEN, so the reader cannot
 * plan. It does not say what still works, so the reasonable assumption is that the whole
 * workspace is broken, which is the support ticket this copy generates. And it is written
 * about Phil in the third person, so a deliberate product limit reads like a system
 * failure. A refusal a product CHOSE should never look like a system that broke.
 *
 * THE TRAP THIS MODULE EXISTS TO AVOID. `claim_agent_credit` returns `reset_at` as
 * tomorrow's UTC midnight, and it returns that SAME value whether the daily request cap
 * or the monthly token cap refused the turn:
 *
 *   next_reset TIMESTAMPTZ := date_trunc('day', timezone('utc', now())) + interval '1 day'
 *
 * So rendering `reset_at` for a workspace that exhausted its MONTH promises Phil back
 * tomorrow, and he is not back tomorrow. That is a worse failure than saying nothing:
 * "soon" is vague, but "tomorrow" is wrong, and the person plans around it. Which cap
 * bound is therefore DERIVED here from the token numbers rather than read from a field,
 * because no field carries it.
 *
 * The date arithmetic duplicates `src/features/billing/philCapacityCopy.ts` on purpose.
 * Edge and src are separate runtimes and this repo forbids importing across them (see
 * `.claude/rules/edge-functions.md`); the mirror is deliberate, like the LAM type mirror.
 * If the reset rule in `claim_agent_credit` ever changes, both copies move.
 */

export type QuotaLimitKind = 'daily' | 'monthly';

export interface QuotaRefusalInput {
  /** Monthly cache-weighted token cap, from the claim. 0 or null means no monthly cap. */
  monthlyTokenCap?: number | null;
  /** Month-to-date cache-weighted tokens used. */
  monthlyTokensUsed?: number | null;
  /** Tomorrow's UTC midnight, as the claim reports it. Only correct for a DAILY refusal. */
  resetAt?: string | null;
  now?: Date;
}

/**
 * Which ceiling actually refused the turn.
 *
 * The monthly check runs FIRST in `claim_agent_credit`, so a workspace over both is
 * refused for the month, and the month is the honest thing to tell them: clearing the
 * daily cap at midnight would not give them a turn back.
 *
 * Defaults to `daily` when the monthly numbers are absent or the cap is zero. A missing
 * number must never upgrade a refusal to "back on the 1st" when the truth is "back
 * tomorrow", because that is the wrong direction to be wrong in: it strands someone who
 * could have carried on working in the morning.
 */
export function deriveLimitKind(input: QuotaRefusalInput): QuotaLimitKind {
  const cap = typeof input.monthlyTokenCap === 'number' ? input.monthlyTokenCap : 0;
  const used = typeof input.monthlyTokensUsed === 'number' ? input.monthlyTokensUsed : 0;
  if (!Number.isFinite(cap) || cap <= 0) return 'daily';
  if (!Number.isFinite(used)) return 'daily';
  return used >= cap ? 'monthly' : 'daily';
}

/** "1 October". UTC, because the caps are keyed to UTC month and day boundaries. */
function formatUtcDate(date: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  }).format(date);
}

/** First of the next month, UTC: when `date_trunc('month', ...)` next moves. */
export function monthlyResetDate(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
}

/**
 * The sentence Phil says, in the first person.
 *
 * Structure is fixed and each part earns its place: what happened, when it ends, what
 * still works, and the one action that changes it. The third is the one people actually
 * need and the one the old copy omitted.
 */
export function buildQuotaRefusalText(input: QuotaRefusalInput = {}): string {
  const now = input.now ?? new Date();
  const kind = deriveLimitKind(input);

  if (kind === 'monthly') {
    const back = formatUtcDate(monthlyResetDate(now));
    return [
      `I have to stop here for this month. Your workspace has used all of its conversations with me, and the allowance resets on ${back}.`,
      'Nothing is lost. Your drafts, files and everything I remember about the organization are still here, and the rest of the workspace works normally.',
      'If you need me before then, an admin can move the workspace to a higher plan in Settings and I will pick straight back up.',
    ].join('\n\n');
  }

  // Daily. `reset_at` IS correct for this branch, so use it when it parses and fall back
  // to the plain phrasing when it does not, rather than printing an Invalid Date.
  const parsed = input.resetAt ? new Date(input.resetAt) : null;
  const back =
    parsed && !Number.isNaN(parsed.getTime()) ? ` I am back on ${formatUtcDate(parsed)}.` : '';
  return [
    `That is all the conversations I can have with you today.${back} The daily allowance resets every morning, so this is a pause rather than a stop.`,
    'Nothing is lost, and the rest of the workspace works normally in the meantime.',
  ].join('\n\n');
}

/**
 * What Phil says when the quota LEDGER itself could not be read, after a retry.
 *
 * Deliberately NOT `buildQuotaRefusalText`. That copy names a reset date and
 * tells the reader they are out of turns; saying that to someone who has plenty
 * of quota left is a false statement about their account, and it sends them to
 * support or to an upgrade page for a problem a retry would have fixed. This
 * says the true thing instead: the meter is down, try again.
 */
export const QUOTA_UNAVAILABLE_TEXT =
  "I could not check this workspace's AI usage just now, so I have stopped rather than " +
  'run a turn I cannot account for. Please try again in a moment. Everything else in the ' +
  'workspace still works.';
