/**
 * Whole-period giving aggregate, computed on the server so the model never adds
 * numbers.
 *
 * WHY THIS EXISTS. Asked "how much have we received in donations", Phil answered
 * $13,150 "from a 25-gift sample" while Financials > Money In showed $169,100.
 * The only donations read was `list_recent_donations`, a capped sample, and the
 * model summed its rows. This module is the aggregate that read never was.
 *
 * THE RULE IT MIRRORS. Every figure here uses the same counting rule as the
 * Money In screen, so Phil and the product cannot disagree about the same rows:
 *
 *   - A gift counts as received when its status is empty or `completed`
 *     (case-insensitive). Source: `isCompletedDonation` in
 *     src/features/financials/utils/aggregateFinancialComposition.ts and
 *     `isCompleted` in .../income-channels/incomeChannelModel.ts, which carry
 *     the identical rule on purpose.
 *   - Agency (pass-through) gifts are not the organization's money and are
 *     excluded, as `buildIncomeChannels` excludes them.
 *   - The amount is the recorded `amount`, summed with no conversion.
 *
 * Where this module is stricter than the screen it says so in its output rather
 * than silently differing: it refuses to add gifts across currencies, or gifts
 * whose currency is unrecorded, because the screen's `$` prefix is an
 * assumption and a stated total must not be.
 *
 * Pure: no I/O, no clock (the caller passes `now`), no `any`, no em dashes.
 */

export type GivingPeriodKind =
  'all_time' | 'calendar_year_to_date' | 'fiscal_year_to_date' | 'last_n_days';

export const GIVING_PERIOD_KINDS: readonly GivingPeriodKind[] = [
  'all_time',
  'calendar_year_to_date',
  'fiscal_year_to_date',
  'last_n_days',
];

export type GivingPeriod = {
  kind: GivingPeriodKind;
  /** Inclusive lower bound on `created_at`, or null for all time. */
  start: string | null;
  /** Inclusive upper bound on `created_at`: the moment the read ran. */
  end: string;
  label: string;
  /** Only for fiscal_year_to_date: the start month used, and whether it was configured. */
  fiscalYearStartMonth?: number;
  fiscalYearConfigured?: boolean;
};

export type GiftRow = {
  amount: unknown;
  currency: unknown;
  status: unknown;
  program_id: unknown;
  fund: unknown;
  is_agency_transaction: unknown;
  donor_name?: unknown;
  note?: unknown;
  received_date?: unknown;
  created_at?: unknown;
};

type Bucket = { amount: number; giftCount: number };
export type NamedBucket = { key: string; label: string; amount: number; giftCount: number };

export type GivingSummary = {
  totalReceived: number | null;
  totalReceivedExcludingTestGifts?: number | null;
  testGiftAmountTotal?: number;
  totalByReceivedDate?: number | null;
  totalByReceivedDateExcludingTestGifts?: number | null;
  giftCountByReceivedDate?: number;
  totalReason: string | null;
  giftCount: number;
  currency: string | null;
  byCurrency: Array<{ currency: string; amount: number; giftCount: number }>;
  unknownCurrencyGiftCount: number;
  byProgram: NamedBucket[] | null;
  byProgramReason: string | null;
  byFund: NamedBucket[] | null;
  byFundReason: string | null;
  excluded: {
    notReceived: { giftCount: number; byStatus: Record<string, number> };
    agencyTransactions: { giftCount: number };
    unusableAmount: { giftCount: number };
  };
};

/** Breakdown rows shown before the tail is folded into one "other" row. */
export const BREAKDOWN_ROW_CAP = 12;

const DAY_MS = 24 * 60 * 60 * 1000;
const cents = (value: number): number => Math.round((value + Number.EPSILON) * 100) / 100;
const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** The screen's rule: an empty status or `completed` is money received. */
export function isReceivedStatus(status: unknown): boolean {
  const s = text(status).toLowerCase();
  return s === '' || s === 'completed';
}

/** A finite recorded amount, or null. Mirrors `moneyValue` in financialEvidence.ts. */
function amountOf(value: unknown): number | null {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** ISO 4217-shaped code, upper-cased, or null. Mirrors `recordedCurrency`. */
function currencyOf(value: unknown): string | null {
  const s = text(value);
  return /^[a-z]{3}$/i.test(s) ? s.toUpperCase() : null;
}

function validMonth(value: unknown): number | null {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 12 ? n : null;
}

/**
 * Resolve the requested period against `now` (UTC). Calendar and fiscal
 * boundaries are UTC midnights; the screen computes calendar year to date in
 * the viewer's local time, which can differ by a few hours at the boundary.
 */
export function resolveGivingPeriod(
  kind: GivingPeriodKind,
  now: Date,
  opts: { days?: number; fiscalYearStartMonth?: unknown } = {},
): GivingPeriod {
  const end = now.toISOString();
  const year = now.getUTCFullYear();
  if (kind === 'calendar_year_to_date') {
    return {
      kind,
      start: new Date(Date.UTC(year, 0, 1)).toISOString(),
      end,
      label: `Calendar year ${year} to date`,
    };
  }
  if (kind === 'fiscal_year_to_date') {
    const configured = validMonth(opts.fiscalYearStartMonth);
    const month = configured ?? 1;
    const startYear = now.getUTCMonth() + 1 >= month ? year : year - 1;
    return {
      kind,
      start: new Date(Date.UTC(startYear, month - 1, 1)).toISOString(),
      end,
      label: `Fiscal year to date (year starting ${startYear}-${String(month).padStart(2, '0')}-01)`,
      fiscalYearStartMonth: month,
      fiscalYearConfigured: configured !== null,
    };
  }
  if (kind === 'last_n_days') {
    const days = opts.days ?? 90;
    return {
      kind,
      start: new Date(now.getTime() - days * DAY_MS).toISOString(),
      end,
      label: `Last ${days} days`,
    };
  }
  return { kind: 'all_time', start: null, end, label: 'All time' };
}

function add(map: Map<string, Bucket>, key: string, amount: number): void {
  const bucket = map.get(key) ?? { amount: 0, giftCount: 0 };
  bucket.amount += amount;
  bucket.giftCount += 1;
  map.set(key, bucket);
}

/** Largest first; the tail past the cap folds into one `other` row so nothing is dropped. */
function toRows(
  map: Map<string, Bucket>,
  labelFor: (key: string) => string,
  otherLabel: string,
): NamedBucket[] {
  const sorted = [...map]
    .map(([key, b]) => ({
      key,
      label: labelFor(key),
      amount: cents(b.amount),
      giftCount: b.giftCount,
    }))
    .sort((a, b) => b.amount - a.amount || a.label.localeCompare(b.label));
  if (sorted.length <= BREAKDOWN_ROW_CAP) return sorted;
  const head = sorted.slice(0, BREAKDOWN_ROW_CAP - 1);
  const tail = sorted.slice(BREAKDOWN_ROW_CAP - 1);
  head.push({
    key: 'other',
    label: `${otherLabel} (${tail.length} more)`,
    amount: cents(tail.reduce((s, r) => s + r.amount, 0)),
    giftCount: tail.reduce((s, r) => s + r.giftCount, 0),
  });
  return head;
}

/**
 * Aggregate every gift row already scoped to one organization and one period.
 * Rows must be the WHOLE period: this function cannot tell a sample from a
 * population, so the caller owns completeness and reports it as coverage.
 */
export function summarizeGiving(
  rows: readonly GiftRow[],
  programLabels: Readonly<Record<string, string>> = {},
): GivingSummary {
  const byStatus: Record<string, number> = {};
  let notReceived = 0;
  let agency = 0;
  let unusable = 0;
  let unknownCurrency = 0;
  const currencies = new Map<string, Bucket>();
  const programs = new Map<string, Bucket>();
  const funds = new Map<string, Bucket>();
  let giftCount = 0;
  let total = 0;
  let testGiftTotal = 0;
  let programLinked = 0;
  let fundLinked = 0;

  for (const row of rows) {
    if (row.is_agency_transaction === true) {
      agency += 1;
      continue;
    }
    if (!isReceivedStatus(row.status)) {
      notReceived += 1;
      const s = text(row.status).toLowerCase();
      byStatus[s] = (byStatus[s] ?? 0) + 1;
      continue;
    }
    const amount = amountOf(row.amount);
    if (amount === null) {
      unusable += 1;
      continue;
    }
    giftCount += 1;
    total += amount;
    if (/\btest gift\b|\bsafe to delete\b/i.test(`${text(row.donor_name)} ${text(row.note)}`)) {
      testGiftTotal += amount;
    }
    const currency = currencyOf(row.currency);
    if (currency === null) unknownCurrency += 1;
    else add(currencies, currency, amount);
    const programId = text(row.program_id);
    if (programId) programLinked += 1;
    add(programs, programId || 'unassigned', amount);
    const fund = text(row.fund);
    if (fund) fundLinked += 1;
    add(funds, fund || 'unassigned', amount);
  }

  const single = currencies.size === 1 && unknownCurrency === 0;
  const currency = single ? [...currencies.keys()][0] : null;
  let totalReason: string | null = null;
  if (giftCount === 0) totalReason = null;
  else if (unknownCurrency > 0)
    totalReason = `${unknownCurrency} received gift(s) have no recorded currency, so no combined total is stated.`;
  else if (currencies.size > 1)
    totalReason =
      'Gifts are recorded in more than one currency and are not converted; see byCurrency.';
  else if (unusable > 0)
    totalReason = `${unusable} received gift(s) have no usable amount, so the total would be understated.`;
  const totalUsable = totalReason === null;

  const programName = (key: string) =>
    key === 'unassigned' ? 'Not linked to a program' : (programLabels[key] ?? 'Unnamed program');
  const fundName = (key: string) => (key === 'unassigned' ? 'No fund recorded' : key);

  let byProgramReason: string | null = null;
  if (giftCount === 0) byProgramReason = 'No received gifts in this period.';
  else if (!single)
    byProgramReason = 'Not split by program because the total cannot be stated in one currency.';
  else if (programLinked === 0)
    byProgramReason = `None of the ${giftCount} received gifts in this period is linked to a program, so money in cannot be split by program. Do not estimate a split.`;
  let byFundReason: string | null = null;
  if (giftCount === 0) byFundReason = 'No received gifts in this period.';
  else if (!single)
    byFundReason = 'Not split by fund because the total cannot be stated in one currency.';
  else if (fundLinked === 0)
    byFundReason = `None of the ${giftCount} received gifts in this period records a fund.`;

  return {
    totalReceived: giftCount === 0 ? 0 : totalUsable && single ? cents(total) : null,
    ...(testGiftTotal > 0 && totalUsable && single
      ? {
          totalReceivedExcludingTestGifts: cents(total - testGiftTotal),
          testGiftAmountTotal: cents(testGiftTotal),
        }
      : {}),
    totalReason,
    giftCount,
    currency,
    byCurrency: [...currencies]
      .map(([code, b]) => ({ currency: code, amount: cents(b.amount), giftCount: b.giftCount }))
      .sort((a, b) => a.currency.localeCompare(b.currency)),
    unknownCurrencyGiftCount: unknownCurrency,
    byProgram: byProgramReason === null ? toRows(programs, programName, 'Other programs') : null,
    byProgramReason,
    byFund: byFundReason === null ? toRows(funds, fundName, 'Other funds') : null,
    byFundReason,
    excluded: {
      notReceived: { giftCount: notReceived, byStatus },
      agencyTransactions: { giftCount: agency },
      unusableAmount: { giftCount: unusable },
    },
  };
}
