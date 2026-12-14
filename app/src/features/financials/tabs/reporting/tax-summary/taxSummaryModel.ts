/**
 * Tax summary, the pure half (T404, IRS half). For one calendar year: what
 * the organization recorded receiving, what it recorded as deductible, cash
 * against noncash, how many distinct donors gave, and the two counts the
 * IRS vocabulary asks about: gifts at or above 250.00, which need a written
 * acknowledgment (Publication 1771), and noncash gifts at or above 5000.00,
 * which need a qualified appraisal (Form 8283). Nothing is fetched here and
 * nothing is guessed: a gift with no recorded deductible amount falls back
 * to its gift amount and is counted so the fallback is a named gap, and a
 * gift with no date cannot be placed in any year, so it is left out of every
 * total and count and reported only as a gap.
 */
export interface TaxGiftLike {
  amount?: number | string | null;
  status?: string | null;
  received_date?: string | null;
  created_at?: string | null;
  is_noncash?: boolean | null;
  noncash_category?: string | null;
  deductible_amount?: number | string | null;
  donor_id?: string | null;
  donor_email?: string | null;
  donor_name?: string | null;
  is_anonymous?: boolean | null;
  currency?: string | null;
}
export interface TaxMonthRow {
  /** YYYY-MM. */
  key: string;
  label: string;
  gifts: number;
  total: number;
  deductible: number;
}
export interface TaxThresholdRow {
  gifts: number;
  total: number;
}
export interface TaxSummary {
  year: number;
  /** Calendar days, YYYY-MM-DD, inclusive. */
  periodStart: string;
  periodEnd: string;
  giftsReceived: number;
  totalReceived: number;
  deductibleTotal: number;
  /** Gifts whose deductible figure is the gift amount because none was recorded. */
  deductibleFallbacks: number;
  cashGifts: number;
  cashTotal: number;
  noncashGifts: number;
  noncashTotal: number;
  distinctDonors: number;
  /** Anonymous gifts and gifts naming no donor; not in the distinct donor count. */
  unidentifiedGifts: number;
  /** Gifts of 250.00 or more: the written-acknowledgment threshold. */
  acknowledgment: TaxThresholdRow;
  /** Noncash gifts of 5000.00 or more: the qualified-appraisal threshold. */
  appraisal: TaxThresholdRow;
  months: TaxMonthRow[];
  undatedGifts: number;
  /** Gifts read that were not counted: another status, or another year. */
  giftsNotCounted: number;
  foreignCurrencyGifts: number;
  issues: string[];
}

export const ACKNOWLEDGMENT_THRESHOLD = 250;
export const APPRAISAL_THRESHOLD = 5000;
export const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
/** A recorded figure, or null when nothing was recorded. Blank text is nothing. */
const recorded = (value: unknown): number | null => {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && !value.trim()) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};
const day = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const counted = (status: string | null | undefined): boolean => {
  const s = String(status ?? '')
    .trim()
    .toLowerCase();
  return s === '' || s === 'completed';
};
const donorKey = (gift: TaxGiftLike): string | null => {
  if (gift.is_anonymous === true) return null;
  if (gift.donor_id) return `id:${gift.donor_id}`;
  const email = gift.donor_email?.trim().toLowerCase();
  if (email) return `email:${email}`;
  const name = gift.donor_name?.trim().toLowerCase();
  return name ? `name:${name}` : null;
};
const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function taxPeriod(year: number): { periodStart: string; periodEnd: string } {
  return { periodStart: `${year}-01-01`, periodEnd: `${year}-12-31` };
}

export function buildTaxSummary(input: {
  year: number;
  donations: readonly TaxGiftLike[];
  currency: string;
}): TaxSummary {
  const { year, currency } = input;
  const months: TaxMonthRow[] = MONTH_LABELS.map((label, i) => ({
    key: `${year}-${String(i + 1).padStart(2, '0')}`,
    label,
    gifts: 0,
    total: 0,
    deductible: 0,
  }));
  const summary: TaxSummary = {
    year,
    ...taxPeriod(year),
    giftsReceived: 0,
    totalReceived: 0,
    deductibleTotal: 0,
    deductibleFallbacks: 0,
    cashGifts: 0,
    cashTotal: 0,
    noncashGifts: 0,
    noncashTotal: 0,
    distinctDonors: 0,
    unidentifiedGifts: 0,
    acknowledgment: { gifts: 0, total: 0 },
    appraisal: { gifts: 0, total: 0 },
    months,
    undatedGifts: 0,
    giftsNotCounted: 0,
    foreignCurrencyGifts: 0,
    issues: [],
  };
  const donors = new Set<string>();
  const reportCurrency = currency.trim().toUpperCase();

  for (const gift of input.donations) {
    if (!counted(gift.status)) {
      summary.giftsNotCounted += 1;
      continue;
    }
    const when = day(gift.received_date) ?? day(gift.created_at);
    // A gift with no date belongs to no year, so it is reported as a gap and
    // counted nowhere; otherwise every year's summary would carry it.
    if (!when) {
      summary.undatedGifts += 1;
      continue;
    }
    if (when.slice(0, 4) !== String(year)) {
      summary.giftsNotCounted += 1;
      continue;
    }
    const amount = toNumber(gift.amount);
    const deductibleRecorded = recorded(gift.deductible_amount);
    const deductible = deductibleRecorded ?? amount;
    if (deductibleRecorded === null) summary.deductibleFallbacks += 1;

    summary.giftsReceived += 1;
    summary.totalReceived += amount;
    summary.deductibleTotal += deductible;
    if (gift.is_noncash === true) {
      summary.noncashGifts += 1;
      summary.noncashTotal += amount;
      if (amount >= APPRAISAL_THRESHOLD) {
        summary.appraisal.gifts += 1;
        summary.appraisal.total += amount;
      }
    } else {
      summary.cashGifts += 1;
      summary.cashTotal += amount;
    }
    if (amount >= ACKNOWLEDGMENT_THRESHOLD) {
      summary.acknowledgment.gifts += 1;
      summary.acknowledgment.total += amount;
    }
    const key = donorKey(gift);
    if (key) donors.add(key);
    else summary.unidentifiedGifts += 1;
    const giftCurrency = gift.currency?.trim().toUpperCase();
    if (giftCurrency && giftCurrency !== reportCurrency) summary.foreignCurrencyGifts += 1;

    const row = months[Number(when.slice(5, 7)) - 1];
    if (!row) continue;
    row.gifts += 1;
    row.total += amount;
    row.deductible += deductible;
  }
  summary.distinctDonors = donors.size;

  const { issues } = summary;
  if (!summary.giftsReceived) issues.push(`No completed gifts are recorded for ${year}.`);
  if (summary.deductibleFallbacks)
    issues.push(
      `${plural(summary.deductibleFallbacks, 'gift carries', 'gifts carry')} no recorded deductible amount; the deductible total counts the full gift amount for ${summary.deductibleFallbacks === 1 ? 'it' : 'them'}.`,
    );
  if (summary.undatedGifts)
    issues.push(
      `${plural(summary.undatedGifts, 'gift carries', 'gifts carry')} no received or created date, so ${summary.undatedGifts === 1 ? 'it is' : 'they are'} left out of every total until a date is recorded.`,
    );
  if (summary.unidentifiedGifts)
    issues.push(
      `${plural(summary.unidentifiedGifts, 'gift is', 'gifts are')} anonymous or ${summary.unidentifiedGifts === 1 ? 'names' : 'name'} no donor; the distinct donor count leaves ${summary.unidentifiedGifts === 1 ? 'it' : 'them'} out.`,
    );
  if (summary.foreignCurrencyGifts)
    issues.push(
      `${plural(summary.foreignCurrencyGifts, 'gift is', 'gifts are')} recorded in a currency other than ${reportCurrency}; amounts are summed as recorded, without conversion.`,
    );
  return summary;
}
