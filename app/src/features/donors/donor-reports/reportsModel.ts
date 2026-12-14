/**
 * Donor Reports: the pure data model.
 *
 * Everything the Reports tab shows is DERIVED from the donation rows the
 * workspace already fetched. There is no reports table, no reports API module,
 * and no migration behind this surface, on purpose: retention, LYBUNT/SYBUNT
 * and year-end totals are all restatements of the same 211 rows, and a stored
 * copy would be a second truth to keep in sync.
 *
 * THREE THINGS THIS FILE IS CAREFUL ABOUT, because each one is a shipped bug in
 * this repo's history:
 *
 * 1. `created_at` is the ROW INSERT time. For imported history that is the day
 *    of the import, not the day of the gift, which is how every donor once read
 *    as "last gift 5 days ago". `received_date` is the truth when present, and
 *    `created_at` is only the fallback. Same rule as `hooks/useDonorList.ts`.
 * 2. Years are read off the DATE STRING, never off `new Date(...).getFullYear()`.
 *    `received_date` is a bare `date` (`2025-01-01`), which `Date` parses as UTC
 *    midnight; in any negative-offset timezone that renders as 2024, silently
 *    moving New Year's gifts into the prior tax year.
 * 3. Donor identity is normalized email first, else normalized name. That is
 *    byte-for-byte the rule `useDonorList` uses, so a donor count here can be
 *    reconciled against the Directory instead of quietly disagreeing with it.
 */

/**
 * Statuses that must never count toward a report figure. A refunded gift on a
 * year-end statement is a wrong number in a legally adjacent document.
 *
 * Everything NOT named here counts, including a missing status: this filter
 * subtracts only what is provably not a gift, so an unfamiliar status can never
 * silently vanish from a total. Against prod today all 211 rows are
 * `completed`, so this excludes nothing; it is here for the org that refunds
 * one. The count of what it removed is surfaced, never swallowed.
 */
const NON_COUNTABLE_STATUSES = new Set([
  'refunded',
  'partially_refunded',
  'failed',
  'cancelled',
  'canceled',
  'voided',
  'chargeback',
  'disputed',
]);

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

/** Leading `YYYY-MM-DD` of an ISO date or timestamp, read as text. See header. */
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})/;

/** A donation row as the reports read it: every field optional and unknown. */
interface RawGiftRow {
  id?: unknown;
  amount?: unknown;
  status?: unknown;
  received_date?: unknown;
  created_at?: unknown;
  donor_email?: unknown;
  email?: unknown;
  donor_id?: unknown;
  contact_id?: unknown;
  donor_name?: unknown;
  funder_name?: unknown;
  campaign?: unknown;
  fund?: unknown;
}

const asRow = (value: unknown): RawGiftRow =>
  value && typeof value === 'object' ? (value as RawGiftRow) : {};

const asText = (value: unknown): string => (typeof value === 'string' ? value : '');

const asAmount = (value: unknown): number => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value === 'string') {
    const parsed = Number.parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

/** One gift, flattened to what a report needs. */
export interface ReportGift {
  id: string;
  /** The recorded gift date (`received_date`, else `created_at`), or null. */
  date: string | null;
  year: number | null;
  amount: number;
  /** Campaign or fund, whichever is recorded. Empty when neither is. */
  designation: string;
}

/** One donor's whole giving history, as the reports use it. */
export interface DonorGiving {
  key: string;
  name: string;
  email: string;
  donorId?: string | null;
  gifts: ReportGift[];
  lifetimeTotal: number;
  giftCount: number;
  firstGift: string | null;
  lastGift: string | null;
  /** Every calendar year this donor gave in. */
  years: Set<number>;
}

export interface DonorGivingSet {
  donors: DonorGiving[];
  /** Rows dropped as refunded/failed. Shown when non-zero, never swallowed. */
  excludedGifts: number;
  /** Countable gifts, after exclusions. */
  countedGifts: number;
}

/** The date a gift was actually received. See rule 1 in the file header. */
export function giftDateOf(row: unknown): string | null {
  const r = asRow(row);
  const value = asText(r.received_date) || asText(r.created_at);
  return value || null;
}

/** Calendar year of a recorded date, read as text. See rule 2 in the header. */
export function giftYearOf(iso: string | null): number | null {
  if (!iso) return null;
  const match = ISO_DATE.exec(iso);
  if (match) return Number(match[1]);
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getFullYear();
}

/** `Mar 12, 2025`. Built from the date's own parts, so no timezone shifts it. */
export function formatGiftDate(iso: string | null): string {
  if (!iso) return 'Date not recorded';
  const match = ISO_DATE.exec(iso);
  if (!match) return 'Date not recorded';
  const month = MONTHS[Number(match[2]) - 1];
  if (!month) return 'Date not recorded';
  return `${month} ${Number(match[3])}, ${match[1]}`;
}

/** Whole dollars, for summary figures and list rows. */
export function formatMoney(amount: number): string {
  return `$${Math.round(amount || 0).toLocaleString('en-US')}`;
}

/**
 * Money to the cent, for the one place rounding is a wrong number rather than a
 * tidy one: an itemized year-end statement.
 *
 * Zero of the 211 gifts in this system carry cents today, which is exactly why
 * whole dollars looked safe. The first org that imports Stripe or a split gift
 * gets fractional amounts, and then a statement of two $10.50 gifts prints
 * `$11` and `$11` above a total of `$21`: three numbers, none of them right,
 * on a document a donor may hand to an accountant.
 */
export function formatMoneyExact(amount: number): string {
  return `$${(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * True when any of these amounts carries a fractional dollar. Decided ONCE per
 * statement so a single table never mixes `$500` with `$500.00`.
 */
export function anyCents(amounts: readonly number[]): boolean {
  return amounts.some((amount) => Math.round((amount || 0) * 100) % 100 !== 0);
}

const rawEmailOf = (row: RawGiftRow): string =>
  asText(row.donor_email).trim() || asText(row.email).trim();

const rawDonorIdOf = (row: RawGiftRow): string | null => {
  const id = asText(row.donor_id).trim() || asText(row.contact_id).trim();
  return id || null;
};

/** Normalized email first, else normalized name. See rule 3 in the header. */
export function donorKeyOf(row: unknown): string {
  const r = asRow(row);
  const email = rawEmailOf(r).toLowerCase();
  if (email) return email;
  const name = (asText(r.donor_name) || asText(r.funder_name)).trim().toLowerCase();
  return name ? `name:${name}` : 'anonymous';
}

/** True when the row is a gift a report may count. */
function isCountable(row: RawGiftRow): boolean {
  const status = asText(row.status).trim().toLowerCase();
  return !NON_COUNTABLE_STATUSES.has(status);
}

/**
 * Group raw donation rows into per-donor giving histories.
 *
 * Rows arrive as `unknown[]` (the workspace passes donations through verbatim
 * and different mount sites pass different concrete shapes), so every field is
 * narrowed here rather than asserted.
 */
export function aggregateDonorGiving(rows: readonly unknown[]): DonorGivingSet {
  const byDonor = new Map<string, DonorGiving>();
  let excludedGifts = 0;
  let countedGifts = 0;

  (rows || []).forEach((raw, index) => {
    const row = asRow(raw);
    if (!isCountable(row)) {
      excludedGifts += 1;
      return;
    }
    countedGifts += 1;

    const key = donorKeyOf(row);
    const date = giftDateOf(row);
    const year = giftYearOf(date);
    const gift: ReportGift = {
      id: asText(row.id) || `gift-${index}`,
      date,
      year,
      amount: asAmount(row.amount),
      designation: asText(row.campaign).trim() || asText(row.fund).trim(),
    };

    let donor = byDonor.get(key);
    if (!donor) {
      donor = {
        key,
        name: asText(row.donor_name).trim() || asText(row.funder_name).trim(),
        email: rawEmailOf(row),
        donorId: rawDonorIdOf(row),
        gifts: [],
        lifetimeTotal: 0,
        giftCount: 0,
        firstGift: null,
        lastGift: null,
        years: new Set<number>(),
      };
      byDonor.set(key, donor);
    }

    if (!donor.name) donor.name = asText(row.donor_name).trim() || asText(row.funder_name).trim();
    if (!donor.email) donor.email = rawEmailOf(row);
    if (!donor.donorId) donor.donorId = rawDonorIdOf(row);
    donor.gifts.push(gift);
    donor.lifetimeTotal += gift.amount;
    donor.giftCount += 1;
    if (year != null) donor.years.add(year);
    if (date && (!donor.firstGift || date < donor.firstGift)) donor.firstGift = date;
    if (date && (!donor.lastGift || date > donor.lastGift)) donor.lastGift = date;
  });

  const donors = [...byDonor.values()];
  donors.forEach((donor) => {
    donor.gifts.sort((a, b) => (a.date || '').localeCompare(b.date || ''));
  });
  return { donors, excludedGifts, countedGifts };
}

/**
 * Values a spreadsheet would evaluate as a formula get a leading apostrophe.
 * A donor name is attacker-influenced text in an org that imports lists, and
 * the export's whole purpose is to be opened in Excel. `-` is deliberately NOT
 * in the set, because a negative adjustment amount is a legitimate value.
 */
const FORMULA_LEAD = /^[=+@\t\r]/;

/** RFC 4180 quoting: every field quoted, embedded quotes doubled. */
function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value);
  const safe = FORMULA_LEAD.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

/** Serialize a header row plus body rows to CSV text. */
export function toCsv(headers: readonly string[], rows: readonly (readonly unknown[])[]): string {
  return [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\n');
}
