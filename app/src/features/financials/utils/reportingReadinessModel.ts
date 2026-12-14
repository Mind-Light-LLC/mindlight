/**
 * Pure reporting-readiness model (Wave 0 mid-market must-win strip).
 * UI and Phil `get_reporting_readiness` must agree on these rules.
 */

import { classifyAttributionNeeds, type AttributionTxnLike } from './operatingFinanceModel';

export const REPORTING_READINESS_GIFT_WINDOW_DAYS = 30;
export const REPORTING_READINESS_GRANT_DEADLINE_DAYS = 30;

export type ReportingReadinessDeepLinks = {
  spending: 'spending';
  grants: 'grants';
  donors: 'donors';
};

export type ReportingReadiness = {
  uncodedExpenseCount: number;
  grantsNeedingAttentionCount: number;
  unthankedGiftCount: number;
  deepLinks: ReportingReadinessDeepLinks;
  incompleteness: string[];
  asOf: string;
};

export type GrantReadinessLike = {
  id?: string | null;
  status?: string | null;
  program_id?: string | null;
  deadline?: string | null;
  amount_awarded?: number | string | null;
  decision_date?: string | null;
};

export type GiftReadinessLike = {
  id?: string | null;
  status?: string | null;
  amount?: number | string | null;
  created_at?: string | null;
  thanked_at?: string | null;
};

const AWARDED_STATUSES = new Set(['awarded', 'active', 'reporting', 'open', 'in_progress']);

const PIPELINE_STATUSES = new Set([
  'researching',
  'drafting',
  'in_review',
  'in review',
  'submitted',
  'pending',
]);

const COMPLETED_GIFT_STATUSES = new Set(['completed', 'succeeded', 'paid', 'success']);

export const REPORTING_READINESS_DEEP_LINKS: ReportingReadinessDeepLinks = {
  spending: 'spending',
  grants: 'grants',
  donors: 'donors',
};

function parseDate(iso: string | null | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

function daysFrom(asOf: Date, iso: string | null | undefined): number | null {
  const d = parseDate(iso);
  if (!d) return null;
  return (d.getTime() - asOf.getTime()) / (24 * 60 * 60 * 1000);
}

/** Expenses missing program and/or category (same bar as Operating Finance inbox). */
export function countUncodedExpenses(transactions: readonly AttributionTxnLike[]): number {
  return transactions.filter((t) => classifyAttributionNeeds(t).needsAttention).length;
}

/**
 * Grants needing attention:
 * - Awarded/active without program_id (allocation wave not required yet)
 * - Pipeline status with deadline within GRANT_DEADLINE_DAYS
 */
export function countGrantsNeedingAttention(
  grants: readonly GrantReadinessLike[],
  asOf: Date = new Date(),
  deadlineDays: number = REPORTING_READINESS_GRANT_DEADLINE_DAYS,
): number {
  let n = 0;
  for (const g of grants) {
    const status = String(g.status ?? '')
      .trim()
      .toLowerCase();
    const hasProgram = Boolean(g.program_id && String(g.program_id).trim());

    if (AWARDED_STATUSES.has(status) && !hasProgram) {
      n += 1;
      continue;
    }

    if (PIPELINE_STATUSES.has(status)) {
      const days = daysFrom(asOf, g.deadline ?? null);
      if (days !== null && days >= 0 && days <= deadlineDays) {
        n += 1;
      }
    }
  }
  return n;
}

/**
 * Recent completed gifts without thanked_at.
 * When thanked_at is never present on rows, all recent completed gifts count
 * (honest pre-Wave-3 state: no thank-you trail recorded).
 */
export function countUnthankedGifts(
  gifts: readonly GiftReadinessLike[],
  asOf: Date = new Date(),
  windowDays: number = REPORTING_READINESS_GIFT_WINDOW_DAYS,
): number {
  const cutoff = asOf.getTime() - windowDays * 24 * 60 * 60 * 1000;
  let n = 0;
  for (const g of gifts) {
    const status = String(g.status ?? 'completed')
      .trim()
      .toLowerCase();
    if (status && !COMPLETED_GIFT_STATUSES.has(status)) continue;
    const created = parseDate(g.created_at ?? null);
    if (!created || created.getTime() < cutoff) continue;
    if (g.thanked_at && String(g.thanked_at).trim()) continue;
    n += 1;
  }
  return n;
}

export function buildReportingReadiness(input: {
  transactions?: readonly AttributionTxnLike[] | null;
  grants?: readonly GrantReadinessLike[] | null;
  gifts?: readonly GiftReadinessLike[] | null;
  asOf?: Date | string | null;
}): ReportingReadiness {
  const asOfDate =
    input.asOf instanceof Date
      ? input.asOf
      : input.asOf
        ? (parseDate(input.asOf) ?? new Date())
        : new Date();

  const transactions = input.transactions ?? [];
  const grants = input.grants ?? [];
  const gifts = input.gifts ?? [];

  const uncodedExpenseCount = countUncodedExpenses(transactions);
  const grantsNeedingAttentionCount = countGrantsNeedingAttention(grants, asOfDate);
  const unthankedGiftCount = countUnthankedGifts(gifts, asOfDate);

  const incompleteness: string[] = [];
  if (transactions.length === 0) {
    incompleteness.push('No financial transactions loaded yet.');
  }
  if (grants.length === 0) {
    incompleteness.push('No grant applications loaded yet.');
  }
  if (gifts.length === 0) {
    incompleteness.push('No donations loaded yet.');
  }
  const anyThankedField = gifts.some((g) => g.thanked_at != null && String(g.thanked_at).trim());
  if (gifts.length > 0 && !anyThankedField && unthankedGiftCount > 0) {
    incompleteness.push(
      'Thank-you trail is not recorded yet; recent completed gifts count as needing attention.',
    );
  }

  return {
    uncodedExpenseCount,
    grantsNeedingAttentionCount,
    unthankedGiftCount,
    deepLinks: { ...REPORTING_READINESS_DEEP_LINKS },
    incompleteness,
    asOf: asOfDate.toISOString(),
  };
}

export function reportingReadinessTotal(r: ReportingReadiness): number {
  return r.uncodedExpenseCount + r.grantsNeedingAttentionCount + r.unthankedGiftCount;
}
