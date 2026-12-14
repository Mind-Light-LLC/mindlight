/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SUGGESTED ASK AMOUNT — a defensible next-gift number, or nothing at all
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pure, React-free, unit-tested. Given one donor's gift history, returns the
 * amount a fundraiser could reasonably ask for next, the plain-English evidence
 * that produced it, and a confidence DERIVED from how much history exists.
 *
 * THE THREE RULES THIS FILE ENFORCES ON ITSELF.
 *
 *   1. Never a number without a basis. `amount` and `basis` are returned
 *      together or not at all, because a bare figure in a fundraiser's hands
 *      becomes an authority nobody can audit. The basis names the gift count,
 *      the span, the largest gift and the most recent gift, so a human can
 *      check the arithmetic against the donor's record in seconds.
 *
 *   2. Null beats a guess. Fewer than MIN_GIFTS dated gifts is a single point,
 *      not a pattern, and there is no honest upgrade step off one observation.
 *      The caller renders "not enough giving history yet", never a $0 tile and
 *      never a made-up floor.
 *
 *   3. Confidence is measured, not asserted. It falls out of gift count, the
 *      span the gifts cover, and how long ago the last one was. Nothing here
 *      predicts, scores propensity, or screens wealth: it describes what has
 *      already been given and steps modestly above it.
 *
 * THE RULE ITSELF, and why each part is defensible.
 *
 *   ANCHOR    The largest gift inside the recent window (RECENT_WINDOW_DAYS),
 *             because what a donor gave two months ago says more about what
 *             they can give than what they gave six years ago. When the recent
 *             window holds fewer than MIN_GIFTS gifts there is nothing to
 *             anchor on there, so the whole history is used and the recency
 *             damping below carries the correction instead.
 *
 *   STEP      A modest upgrade above the anchor, sized by how many gifts back
 *             it. Four or more recent gifts is an established relationship and
 *             earns +25 percent; three earns +15; exactly two earns +5. A donor
 *             whose whole history is squeezed into under BURST_SPAN_DAYS is one
 *             burst (a campaign, a memorial), not a habit, so the step is
 *             removed entirely and the anchor stands.
 *
 *   DAMPING   A lapsed donor is asked at or below what they have already given,
 *             never above it. Past LAPSE_SOFT_DAYS the number is damped to 90
 *             percent, past LAPSE_HARD_DAYS to 75, because the job with a quiet
 *             donor is re-engagement and an inflated ask is how you lose them.
 *
 *   ROUNDING  To a number a human would actually say out loud. $10 steps under
 *             $100, $25 under $1,000, $100 under $10,000, $500 above that.
 *
 * WHAT IS NOT HERE. No open rates, no engagement scores, no wealth screen, no
 * capacity estimate. Gifts with no recorded date cannot be placed on a
 * timeline, so they are excluded from every calculation and the basis says how
 * many were left out. `donations.received_date` is the date to pass in;
 * `created_at` is the row-insert time, which for imported history is the day of
 * the import and not the gift.
 */

// ─── TYPES ─────────────────────────────────────────────────────────────

/** One gift, as loosely as the donations table actually hands them over. */
export interface AskGift {
  /** Gift amount. Numeric columns arrive as strings from PostgREST. */
  amount?: number | string | null;
  /** The date the gift was RECEIVED (`received_date`), not the row insert time. */
  date?: string | null;
}

/** How much history stands behind the number. Derived, never asserted. */
export type AskConfidence = 'low' | 'medium' | 'high';

export interface AskSuggestion {
  /** Dollars, rounded to a number a human would say out loud. */
  amount: number;
  /** One plain-English sentence naming the evidence that produced `amount`. */
  basis: string;
  confidence: AskConfidence;
}

export interface AskAmountOptions {
  /** Injectable clock so the rule is deterministic under test. */
  now?: Date;
}

// ─── CONSTANTS ─────────────────────────────────────────────────────────

/** Below this many dated gifts there is no pattern, so there is no suggestion. */
const MIN_GIFTS = 2;
/** Two years. Gifts inside this window set the anchor when there are enough. */
const RECENT_WINDOW_DAYS = 730;
/** A history squeezed into under three months is one burst, not a habit. */
const BURST_SPAN_DAYS = 90;
/** Past a year quiet, hold the number back. */
const LAPSE_SOFT_DAYS = 365;
/** Past two years quiet, hold it back further. */
const LAPSE_HARD_DAYS = 730;
/** The smallest suggestion worth printing. */
const MIN_ASK = 10;

const DAY_MS = 24 * 60 * 60 * 1000;

// ─── HELPERS ───────────────────────────────────────────────────────────

interface DatedGift {
  amount: number;
  time: number;
}

/** Parse one loose gift into a dated, positive-amount record, or null. */
function toDatedGift(gift: AskGift): DatedGift | null {
  const amount = typeof gift.amount === 'string' ? parseFloat(gift.amount) : Number(gift.amount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  if (!gift.date) return null;
  const time = new Date(gift.date).getTime();
  if (Number.isNaN(time)) return null;
  return { amount, time };
}

function wholeDays(fromMs: number, toMs: number): number {
  return Math.max(0, Math.floor((toMs - fromMs) / DAY_MS));
}

function money(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function plural(count: number, unit: string): string {
  return `${count} ${unit}${count === 1 ? '' : 's'}`;
}

/** "18 days" / "7 months" / "3 years", whichever a human would say. */
function spanPhrase(days: number): string {
  if (days < 45) return plural(Math.max(days, 1), 'day');
  const months = Math.round(days / 30);
  if (months < 24) return plural(months, 'month');
  return plural(Math.round(days / 365), 'year');
}

/** Round to a figure a fundraiser would say out loud, never below MIN_ASK. */
export function roundToCleanAsk(value: number): number {
  const step = value < 100 ? 10 : value < 1000 ? 25 : value < 10000 ? 100 : 500;
  return Math.max(MIN_ASK, Math.round(value / step) * step);
}

/**
 * Confidence read off the evidence: how many gifts, over how long, how recently.
 * `high` needs a sustained, current relationship; anything thin or stale is `low`.
 */
export function deriveAskConfidence(
  giftCount: number,
  spanDays: number,
  daysSinceLast: number,
): AskConfidence {
  if (giftCount >= 5 && spanDays >= 730 && daysSinceLast <= LAPSE_SOFT_DAYS) return 'high';
  if (giftCount >= 3 && spanDays >= 180 && daysSinceLast <= LAPSE_HARD_DAYS) return 'medium';
  return 'low';
}

/** The upgrade step above the anchor, sized by how many gifts back it. */
function upgradeStep(anchorCount: number, spanDays: number): number {
  if (spanDays < BURST_SPAN_DAYS) return 1;
  if (anchorCount >= 4) return 1.25;
  if (anchorCount === 3) return 1.15;
  return 1.05;
}

/** Recency damping. A quiet donor is asked at or below their proven level. */
function recencyDamping(daysSinceLast: number): number {
  if (daysSinceLast > LAPSE_HARD_DAYS) return 0.75;
  if (daysSinceLast > LAPSE_SOFT_DAYS) return 0.9;
  return 1;
}

// ─── THE RULE ──────────────────────────────────────────────────────────

/**
 * Suggest the next ask for one donor, or null when the history cannot justify a
 * number. The returned `basis` always names the evidence; there is no code path
 * that returns an amount without one.
 */
export function suggestAskAmount(
  gifts: readonly AskGift[] | null | undefined,
  options: AskAmountOptions = {},
): AskSuggestion | null {
  const all = gifts ?? [];
  const dated: DatedGift[] = [];
  let undated = 0;
  for (const gift of all) {
    const parsed = toDatedGift(gift);
    if (parsed) dated.push(parsed);
    else undated += 1;
  }
  if (dated.length < MIN_GIFTS) return null;

  dated.sort((a, b) => a.time - b.time);
  const nowMs = (options.now ?? new Date()).getTime();

  const first = dated[0];
  const latest = dated[dated.length - 1];
  const daysSinceLast = wholeDays(latest.time, nowMs);
  const spanDays = wholeDays(first.time, latest.time);

  // Anchor on the recent window when it holds enough gifts to be a pattern;
  // otherwise the whole history anchors and the damping below does the work.
  const recent = dated.filter((g) => wholeDays(g.time, nowMs) <= RECENT_WINDOW_DAYS);
  const anchorSet = recent.length >= MIN_GIFTS ? recent : dated;
  const largest = (set: readonly DatedGift[]) =>
    set.reduce((m, g) => (g.amount > m ? g.amount : m), 0);
  const anchor = largest(anchorSet);
  const largestOverall = largest(dated);
  const anchorSpanDays = wholeDays(anchorSet[0].time, anchorSet[anchorSet.length - 1].time);

  const step = upgradeStep(anchorSet.length, anchorSpanDays);
  const damping = recencyDamping(daysSinceLast);
  const amount = roundToCleanAsk(anchor * step * damping);
  const confidence = deriveAskConfidence(dated.length, spanDays, daysSinceLast);

  let basis =
    `Based on ${plural(dated.length, 'gift')} over ${spanPhrase(spanDays)}, ` +
    `largest ${money(largestOverall)}, most recent ${money(latest.amount)}.`;
  if (anchor !== largestOverall) {
    basis += ` The number is anchored on the ${plural(anchorSet.length, 'gift')} from the last two years (largest ${money(anchor)}), because older giving is a weaker guide.`;
  }
  if (damping < 1) {
    basis += ` Their last gift was ${spanPhrase(daysSinceLast)} ago, so the number is held at or below what they have already given.`;
  } else if (step === 1) {
    basis += ` Those gifts all landed inside ${spanPhrase(anchorSpanDays)}, which reads as one burst rather than a habit, so the anchor stands with no upgrade step.`;
  }
  if (undated > 0) {
    basis += ` ${plural(undated, 'gift')} with no recorded date could not be placed on the timeline and ${undated === 1 ? 'was' : 'were'} left out.`;
  }

  return { amount, basis, confidence };
}
