/**
 * Donor relations, the pure half (T404, donor template). For one calendar
 * year: every donor who gave, how often, when first and last, and how much,
 * with the headline figures a board reads first. Replaces the figures the
 * jsPDF "Donor Relations Report" printed. Nothing is fetched here: the rows
 * come in, the year comes in, and what cannot be placed (a gift with no
 * date, a gift with no donor) is counted and said, never silently dropped.
 *
 * Email addresses are read only to tell donors apart. They never reach a
 * row's display name, because the paper leaves the organization.
 */
export interface DonorGiftLike {
  donor_name?: string | null;
  donor_email?: string | null;
  donor_id?: string | null;
  is_anonymous?: boolean | null;
  amount?: number | string | null;
  status?: string | null;
  received_date?: string | null;
  created_at?: string | null;
  is_noncash?: boolean | null;
  deductible_amount?: number | string | null;
  currency?: string | null;
}

export interface TaxYear {
  /** The select value, e.g. "2026". */
  key: string;
  label: string;
  year: number;
  /** Calendar days, YYYY-MM-DD, inclusive. */
  start: string;
  end: string;
}

export interface DonorRow {
  name: string;
  gifts: number;
  firstGift: string | null;
  lastGift: string | null;
  total: number;
  noncash: number;
  anonymous: boolean;
}

export interface DonorRelationsReport {
  period: TaxYear;
  /** Sorted by total descending, then by name. */
  donors: DonorRow[];
  donorCount: number;
  giftCount: number;
  totalReceived: number;
  averageGift: number;
  /** Named donors whose earliest gift across every row given falls in the year. */
  firstTimeDonors: number;
  returningDonors: number;
  /** Counted gifts with neither a received date nor a created date, any year. */
  undatedGifts: number;
  /** Gifts in the year with no donor name on the row. */
  unnamedGifts: number;
  /** Every row given, before the year filter. */
  rowsRead: number;
  issues: string[];
}

export const ANONYMOUS_KEY = 'anonymous';
export const ANONYMOUS_LABEL = 'Anonymous';
export const UNNAMED_LABEL = 'Name not recorded';

const toNumber = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};
const day = (value: string | null | undefined): string | null => {
  if (!value) return null;
  const s = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : null;
};
const trimmed = (value: string | null | undefined): string => (value ?? '').trim();

/** The same rule the old PDF used: a gift counts when its status is completed or unset. */
export const countsAsGift = (gift: DonorGiftLike): boolean =>
  gift.status == null || String(gift.status).toLowerCase() === 'completed';

/** Received date when present, else the row's created date. */
export const giftDay = (gift: DonorGiftLike): string | null =>
  day(gift.received_date) ?? day(gift.created_at);

export const isAnonymousGift = (gift: DonorGiftLike): boolean =>
  gift.is_anonymous === true ||
  (!trimmed(gift.donor_name) && !trimmed(gift.donor_email) && !trimmed(gift.donor_id));

/** The grouping key: the donor id, else the lower-cased email, else the trimmed name. */
export function donorKey(gift: DonorGiftLike): string {
  if (isAnonymousGift(gift)) return ANONYMOUS_KEY;
  const id = trimmed(gift.donor_id);
  if (id) return `id:${id}`;
  const email = trimmed(gift.donor_email).toLowerCase();
  if (email) return `email:${email}`;
  return `name:${trimmed(gift.donor_name)}`;
}

export function taxYear(year: number): TaxYear {
  return {
    key: String(year),
    label: String(year),
    year,
    start: `${year}-01-01`,
    end: `${year}-12-31`,
  };
}

/** The last `count` calendar years, the current one first. */
export function taxYears(now: Date = new Date(), count = 5): TaxYear[] {
  const current = now.getUTCFullYear();
  return Array.from({ length: count }, (_, i) => taxYear(current - i));
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export function buildDonorRelationsReport(input: {
  year: number;
  donations: readonly DonorGiftLike[];
}): DonorRelationsReport {
  const period = taxYear(input.year);
  const within = (when: string) => when >= period.start && when <= period.end;
  const rows = new Map<string, DonorRow>();
  const keyOfRow = new Map<DonorRow, string>();
  const earliestByKey = new Map<string, string>();
  let undated = 0;
  let unnamed = 0;
  let giftCount = 0;
  let totalReceived = 0;

  for (const gift of input.donations) {
    if (!countsAsGift(gift)) continue;
    const when = giftDay(gift);
    if (!when) {
      undated += 1;
      continue;
    }
    const key = donorKey(gift);
    const earliest = earliestByKey.get(key);
    if (!earliest || when < earliest) earliestByKey.set(key, when);
    if (!within(when)) continue;

    const amount = toNumber(gift.amount);
    const name = trimmed(gift.donor_name);
    const anonymous = key === ANONYMOUS_KEY;
    if (!name) unnamed += 1;
    giftCount += 1;
    totalReceived += amount;
    const row = rows.get(key) ?? {
      name: anonymous ? ANONYMOUS_LABEL : name || UNNAMED_LABEL,
      gifts: 0,
      firstGift: null,
      lastGift: null,
      total: 0,
      noncash: 0,
      anonymous,
    };
    if (!anonymous && row.name === UNNAMED_LABEL && name) row.name = name;
    row.gifts += 1;
    row.total += amount;
    if (gift.is_noncash === true) row.noncash += amount;
    if (!row.firstGift || when < row.firstGift) row.firstGift = when;
    if (!row.lastGift || when > row.lastGift) row.lastGift = when;
    rows.set(key, row);
    keyOfRow.set(row, key);
  }

  const donors = [...rows.values()].sort(
    (a, b) => b.total - a.total || a.name.localeCompare(b.name),
  );
  let firstTime = 0;
  let returning = 0;
  for (const row of donors) {
    if (row.anonymous) continue;
    const earliest = earliestByKey.get(keyOfRow.get(row) ?? '');
    if (earliest && within(earliest)) firstTime += 1;
    else returning += 1;
  }

  const issues: string[] = [];
  if (!giftCount) issues.push(`No gifts were recorded for ${period.label}.`);
  if (undated)
    issues.push(
      `${plural(undated, 'gift carries', 'gifts carry')} neither a received date nor a created date and could not be placed in a year; the figures leave ${undated === 1 ? 'it' : 'them'} out.`,
    );
  if (unnamed)
    issues.push(
      `${plural(unnamed, 'gift in', 'gifts in')} ${period.label} ${unnamed === 1 ? 'carries' : 'carry'} no donor name; the "${ANONYMOUS_LABEL}" and "${UNNAMED_LABEL}" rows hold ${unnamed === 1 ? 'it' : 'them'}.`,
    );

  return {
    period,
    donors,
    donorCount: donors.length,
    giftCount,
    totalReceived,
    averageGift: giftCount ? totalReceived / giftCount : 0,
    firstTimeDonors: firstTime,
    returningDonors: returning,
    undatedGifts: undated,
    unnamedGifts: unnamed,
    rowsRead: input.donations.length,
    issues,
  };
}
