/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DONOR READINESS — Factual, non-predictive stewardship observations
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Pure, React-free, unit-testable. Given a donor's aggregated giving history,
 * emits a small set of FACTUAL observations about where they sit in the giving
 * lifecycle (e.g. "first gift was N days ago", "N days since last gift").
 *
 * These are observations, never predictions. Nothing here forecasts, scores, or
 * ranks a donor's propensity or likelihood to give again. The copy describes
 * what has already happened and, at most, names the moment a human might choose
 * to reach out.
 */

// ─── TYPES ─────────────────────────────────────────────────────────────

/** Loose shape of an aggregated donor record. Fields are optional/nullable
 *  because upstream aggregation may not populate every one. */
export interface ReadinessDonor {
  giftCount?: number | null;
  firstGift?: string | null;
  lastGift?: string | null;
  sources?: Array<string | null | undefined> | null;
  /** Optional pre-computed velocity label from calculateGivingVelocity. */
  velocityLabel?: string | null;
  /** Optional raw donation rows; only used to detect a growing trend. */
  donations?: Array<{ amount?: number | string | null; created_at?: string | null }> | null;
}

export type ReadinessKind = 'second_gift' | 'lapse_risk' | 'upgrade_ready' | 'recurring_eligible';

export interface ReadinessFlag {
  kind: ReadinessKind;
  label: string;
  reason: string;
  priority: number;
}

export interface ReadinessOptions {
  /** Typical inter-gift interval (days) for the org, from computeOrgCadenceDays. */
  orgCadenceDays: number;
  /** The instant "now" is measured from. Defaults to the real clock; tests pin it. */
  now?: Date;
}

// ─── HELPERS ───────────────────────────────────────────────────────────

/** Whole days between `dateStr` and `now`. Returns a large sentinel for
 *  missing/invalid dates so downstream comparisons treat them as very old. */
export const daysSince = (dateStr: string | null | undefined, now: Date = new Date()): number => {
  if (!dateStr) return 9999;
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return 9999;
  return Math.max(0, Math.floor((now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
};

/** True when the later half of donations averages larger than the earlier half.
 *  Descriptive only — states that recent gifts have been larger, not that they
 *  will keep growing. */
const donationsAreGrowing = (donations: ReadinessDonor['donations']): boolean => {
  if (!donations || donations.length < 2) return false;
  const sorted = [...donations].sort(
    (a, b) => Number(new Date(a?.created_at ?? 0)) - Number(new Date(b?.created_at ?? 0)),
  );
  const mid = Math.floor(sorted.length / 2);
  const firstHalf = sorted.slice(0, mid);
  const secondHalf = sorted.slice(mid);
  if (firstHalf.length === 0 || secondHalf.length === 0) return false;
  const toNum = (v: number | string | null | undefined): number => {
    const n = typeof v === 'string' ? parseFloat(v) : (v ?? 0);
    return Number.isFinite(n) ? (n as number) : 0;
  };
  const firstAvg = firstHalf.reduce((s, d) => s + toNum(d?.amount), 0) / firstHalf.length;
  const secondAvg = secondHalf.reduce((s, d) => s + toNum(d?.amount), 0) / secondHalf.length;
  if (firstAvg <= 0) return secondAvg > 0;
  return ((secondAvg - firstAvg) / firstAvg) * 100 > 15;
};

// ─── ORG CADENCE ───────────────────────────────────────────────────────

/**
 * Median inter-gift interval (in days) across all donors who have given at
 * least twice. For each such donor the interval is the firstGift→lastGift span
 * divided by (giftCount - 1). Falls back to 90 days when there is not enough
 * data.
 */
export const computeOrgCadenceDays = (donors: ReadinessDonor[] | null | undefined): number => {
  const FALLBACK = 90;
  if (!donors || donors.length === 0) return FALLBACK;

  const intervals: number[] = [];
  for (const donor of donors) {
    const giftCount = donor?.giftCount ?? 0;
    if (giftCount < 2) continue;
    if (!donor.firstGift || !donor.lastGift) continue;
    const first = new Date(donor.firstGift);
    const last = new Date(donor.lastGift);
    if (Number.isNaN(first.getTime()) || Number.isNaN(last.getTime())) continue;
    const spanDays = (last.getTime() - first.getTime()) / (1000 * 60 * 60 * 24);
    if (spanDays <= 0) continue;
    const interval = spanDays / (giftCount - 1);
    if (interval > 0 && Number.isFinite(interval)) intervals.push(interval);
  }

  if (intervals.length === 0) return FALLBACK;

  intervals.sort((a, b) => a - b);
  const mid = Math.floor(intervals.length / 2);
  const median =
    intervals.length % 2 === 0 ? (intervals[mid - 1] + intervals[mid]) / 2 : intervals[mid];

  return Math.round(median);
};

// ─── READINESS FLAGS ───────────────────────────────────────────────────

/**
 * Emit factual stewardship observations for a single donor. Each flag names a
 * moment in the giving lifecycle; none predicts or ranks future giving.
 */
export const computeReadiness = (
  donor: ReadinessDonor,
  opts: ReadinessOptions,
): ReadinessFlag[] => {
  const flags: ReadinessFlag[] = [];
  const orgCadenceDays = opts.orgCadenceDays > 0 ? opts.orgCadenceDays : 90;
  const giftCount = donor?.giftCount ?? 0;
  const sinceLast = daysSince(donor?.lastGift, opts.now ?? new Date());

  // Second-gift window: a single gift, still recent.
  if (giftCount === 1 && sinceLast <= 90) {
    flags.push({
      kind: 'second_gift',
      label: 'Second-gift window',
      reason: `First gift ${sinceLast} days ago — securing gift #2 is the highest-leverage moment`,
      priority: 1,
    });
  }

  // Going quiet: repeat donor now past their typical cadence, not yet lapsed.
  if (giftCount >= 2 && sinceLast > orgCadenceDays * 1.5 && sinceLast <= 400) {
    flags.push({
      kind: 'lapse_risk',
      label: 'Going quiet',
      reason: `${sinceLast} days since last gift, past your ~${orgCadenceDays}-day cadence`,
      priority: 2,
    });
  }

  // Giving is growing: recent gifts larger than earlier ones.
  const growing = donor?.velocityLabel === 'Growing' || donationsAreGrowing(donor?.donations);
  if (growing) {
    flags.push({
      kind: 'upgrade_ready',
      label: 'Giving is growing',
      reason: 'Recent gifts are larger than earlier ones',
      priority: 3,
    });
  }

  // Recurring-eligible: several one-time gifts, no recurring plan on record.
  const hasRecurring = (donor?.sources ?? []).some((s) => /recur/i.test(String(s)));
  if (giftCount >= 3 && !hasRecurring) {
    flags.push({
      kind: 'recurring_eligible',
      label: 'Recurring-eligible',
      reason: `${giftCount} one-time gifts, no recurring plan yet`,
      priority: 4,
    });
  }

  return flags;
};
