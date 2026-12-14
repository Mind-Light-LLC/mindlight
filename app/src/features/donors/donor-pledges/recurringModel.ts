/**
 * Pure derivation of recurring givers from recorded gifts. No React, no data
 * access.
 *
 * WHY THIS IS A DERIVATION AND NOT A READ. There is no subscription record in
 * this database. `donations.recurring_series_id` is populated on ZERO of the 43
 * live recurring rows (introspected 2026-08-05), and `recurring_interval` has
 * exactly one distinct value, `month`. So there is nothing to group by except
 * the donor, and nothing anywhere that says a future payment is scheduled.
 *
 * Everything below is therefore an OBSERVATION of past cadence. `expectedNext`
 * is named for what it is: an expectation computed from the last gift, not a
 * scheduled charge. `missed` means the expectation has passed without a gift
 * arriving, which is a fact about the gift history and not a failed payment.
 * The panel that renders this says so in plain words.
 */

import { addMonths, daysUntil, todayIso } from './pledgeModel';

/**
 * Months between gifts, per `donations.recurring_interval`.
 *
 * Live data carries exactly one value, `month`, on all 43 recurring rows. The
 * map exists anyway because the interval is a free text column a connector can
 * write: assuming monthly for an annual giver would report them as three
 * hundred days past due and put a yearly gift into a monthly estimate. Unknown
 * values fall back to monthly, which is what every live row already is.
 */
const INTERVAL_MONTHS: Record<string, number> = {
  month: 1,
  monthly: 1,
  quarter: 3,
  quarterly: 3,
  year: 12,
  yearly: 12,
  annual: 12,
  annually: 12,
};

export function intervalMonths(interval: string): number {
  return INTERVAL_MONTHS[interval.toLowerCase()] ?? 1;
}

/**
 * Grace past the expected date before a sustainer reads as past due. Applied on
 * top of the donor's own interval, so a monthly giver is flagged at 45 days and
 * an annual one at a year plus a fortnight.
 */
export const GRACE_DAYS = 15;

/** Days a cadence of `months` is allowed to run before a gift counts as missed. */
export function missedAfterDays(months: number): number {
  return months * 30 + GRACE_DAYS;
}

/** The subset of a `donations` row this derivation reads. */
interface RecurringGiftRow {
  amount: number;
  donorName: string;
  donorEmail: string;
  /** YYYY-MM-DD, preferring received_date because 207 of 211 rows carry it. */
  day: string;
  interval: string;
}

export interface Sustainer {
  /** Stable grouping key: email when there is one, otherwise the name. */
  key: string;
  name: string;
  email: string;
  /** The most recent recurring gift's amount. Not an average, not a plan. */
  latestAmount: number;
  /** `recurring_interval` off the latest gift, normalised to whole months. */
  intervalMonths: number;
  /** Distinct calendar months with at least one recurring gift. */
  monthsGiven: number;
  giftCount: number;
  totalGiven: number;
  lastGift: string;
  /** Last gift plus their own interval. An expectation from cadence, never a schedule. */
  expectedNext: string;
  /** Days since the last recorded gift. */
  daysSinceLastGift: number;
  /** The expectation passed and nothing arrived. */
  missed: boolean;
}

function readString(source: Record<string, unknown>, key: string): string {
  const value = source[key];
  return typeof value === 'string' ? value.trim() : '';
}

/** Narrow one raw donation row, or null when it is not a recurring gift. */
function toRecurringGift(row: unknown): RecurringGiftRow | null {
  if (!row || typeof row !== 'object') return null;
  const source = row as Record<string, unknown>;
  if (source.is_recurring !== true) return null;

  const rawAmount = source.amount;
  const amount = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount);
  if (!Number.isFinite(amount)) return null;

  const received = readString(source, 'received_date');
  const created = readString(source, 'created_at');
  const day = (received || created).slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;

  return {
    amount,
    donorName: readString(source, 'donor_name'),
    donorEmail: readString(source, 'donor_email').toLowerCase(),
    day,
    interval: readString(source, 'recurring_interval') || 'month',
  };
}

/**
 * Group recurring gifts by donor into sustainers, most recently given first
 * with anyone past their expected date surfaced above the rest.
 *
 * Grouping is by donor and never by series, because no series id is populated.
 */
export function deriveSustainers(rows: unknown[] = [], today: string = todayIso()): Sustainer[] {
  const byDonor = new Map<string, RecurringGiftRow[]>();

  rows.forEach((raw) => {
    const gift = toRecurringGift(raw);
    if (!gift) return;
    const key = gift.donorEmail || gift.donorName.toLowerCase() || 'anonymous';
    const bucket = byDonor.get(key);
    if (bucket) bucket.push(gift);
    else byDonor.set(key, [gift]);
  });

  const sustainers: Sustainer[] = [];
  byDonor.forEach((gifts, key) => {
    const ordered = [...gifts].sort((a, b) => (a.day < b.day ? 1 : -1));
    const latest = ordered[0];
    const lastGift = latest.day;
    const elapsed = daysUntil(lastGift, today);
    const daysSinceLastGift = elapsed === null ? 0 : -elapsed;
    const months = new Set(ordered.map((g) => g.day.slice(0, 7)));
    const step = intervalMonths(latest.interval);

    sustainers.push({
      key,
      name: latest.donorName || latest.donorEmail || 'Anonymous',
      email: latest.donorEmail,
      latestAmount: latest.amount,
      intervalMonths: step,
      monthsGiven: months.size,
      giftCount: ordered.length,
      totalGiven: ordered.reduce((sum, g) => sum + g.amount, 0),
      lastGift,
      expectedNext: addMonths(lastGift, step),
      daysSinceLastGift,
      missed: daysSinceLastGift > missedAfterDays(step),
    });
  });

  return sustainers.sort((a, b) => {
    if (a.missed !== b.missed) return a.missed ? -1 : 1;
    return a.lastGift < b.lastGift ? 1 : -1;
  });
}

export interface SustainerTotals {
  /** Sustainers whose expected date has not passed unmet. */
  onCadence: number;
  missed: number;
  /**
   * Sum of the latest gift from each MONTHLY sustainer still on cadence. An
   * estimate of next month from observed amounts, not a billed or committed
   * figure. A quarterly or annual giver is excluded rather than counted, since
   * their next gift is not due next month.
   */
  estimatedMonthly: number;
}

export function sustainerTotals(sustainers: Sustainer[]): SustainerTotals {
  const onCadence = sustainers.filter((s) => !s.missed);
  return {
    onCadence: onCadence.length,
    missed: sustainers.length - onCadence.length,
    estimatedMonthly: onCadence
      .filter((s) => s.intervalMonths === 1)
      .reduce((sum, s) => sum + s.latestAmount, 0),
  };
}

export interface OneTimeGift {
  key: string;
  donorName: string;
  donorEmail: string;
  amount: number;
  day: string;
  campaign: string;
  source: string;
}

export interface OneTimeGiftTotals {
  count: number;
  totalAmount: number;
}

/**
 * Extract recorded one-time gifts (`is_recurring !== true`), most recent first,
 * for the Gifts segment of Commitments (Board 30).
 */
export function deriveOneTimeGifts(rows: unknown[] = []): OneTimeGift[] {
  const gifts: OneTimeGift[] = [];
  rows.forEach((raw, index) => {
    if (!raw || typeof raw !== 'object') return;
    const source = raw as Record<string, unknown>;
    if (source.is_recurring === true) return;

    const rawAmount = source.amount;
    const amount = typeof rawAmount === 'number' ? rawAmount : Number(rawAmount);
    if (!Number.isFinite(amount) || amount <= 0) return;

    const received = readString(source, 'received_date');
    const created = readString(source, 'created_at');
    const day = (received || created).slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return;

    const id = readString(source, 'id');
    const donorEmail = readString(source, 'donor_email').toLowerCase();
    const donorName = readString(source, 'donor_name') || donorEmail || 'Anonymous';

    gifts.push({
      key: id || `${donorEmail || donorName.toLowerCase()}-${day}-${amount}-${index}`,
      donorName,
      donorEmail,
      amount,
      day,
      campaign: readString(source, 'campaign') || readString(source, 'campaign_name'),
      source: readString(source, 'source'),
    });
  });

  return gifts.sort((a, b) => {
    if (a.day !== b.day) return a.day < b.day ? 1 : -1;
    return b.amount - a.amount;
  });
}

export function oneTimeGiftTotals(gifts: OneTimeGift[]): OneTimeGiftTotals {
  return {
    count: gifts.length,
    totalAmount: gifts.reduce((sum, g) => sum + g.amount, 0),
  };
}
