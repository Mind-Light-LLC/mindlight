/**
 * Schedule B watchlist model for Tax & 990.
 *
 * Form 990 Schedule B generally lists contributors of $5,000+ in the year.
 * The watchlist surfaces donors at or near that bar so staff can review
 * disclosure before the accountant pack goes out. Pure; no IO.
 */

export const SCHEDULE_B_DISCLOSE_THRESHOLD = 5000;
/** Inclusive floor for "near disclosure" (below the hard Schedule B bar). */
export const SCHEDULE_B_NEAR_THRESHOLD = 4000;

export type ScheduleBBand = 'disclose' | 'near' | 'below';

export type ScheduleBGift = {
  id: string;
  amount: number;
  date: string | null;
};

export type ScheduleBDonor = {
  key: string;
  name: string;
  email: string;
  yearTotal: number;
  giftCount: number;
  band: ScheduleBBand;
  gifts: ScheduleBGift[];
};

export type ScheduleBWatchlist = {
  year: number;
  discloseThreshold: number;
  nearThreshold: number;
  donors: ScheduleBDonor[];
  discloseCount: number;
  nearCount: number;
  countedGifts: number;
  excludedGifts: number;
};

type DonationLike = {
  id?: string | null;
  amount?: number | string | null;
  status?: string | null;
  donor_name?: string | null;
  funder_name?: string | null;
  donor_email?: string | null;
  created_at?: string | null;
  donated_at?: string | null;
  date?: string | null;
};

const COUNTABLE = new Set(['completed', 'succeeded', 'paid', 'success']);

function asAmount(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function giftDate(row: DonationLike): string | null {
  const raw = row.donated_at || row.created_at || row.date || null;
  if (!raw) return null;
  const d = new Date(raw);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function giftYear(iso: string | null, fallbackYear: number): number {
  if (!iso) return fallbackYear;
  const y = new Date(iso).getUTCFullYear();
  return Number.isNaN(y) ? fallbackYear : y;
}

function donorKey(row: DonationLike): string {
  const email = String(row.donor_email || '')
    .trim()
    .toLowerCase();
  if (email) return email;
  const name = String(row.donor_name || row.funder_name || '')
    .trim()
    .toLowerCase();
  return name ? `name:${name}` : 'anonymous';
}

function bandFor(total: number, near: number, disclose: number): ScheduleBBand {
  if (total >= disclose) return 'disclose';
  if (total >= near) return 'near';
  return 'below';
}

export type BuildScheduleBOptions = {
  /** Tax year to aggregate. Defaults to UTC calendar year of `asOf`. */
  year?: number;
  asOf?: Date;
  nearThreshold?: number;
  discloseThreshold?: number;
};

/**
 * Aggregate completed gifts into a Schedule B watchlist for one year.
 * Only `disclose` and `near` donors are returned (sorted disclose first, then
 * near, then by year total descending).
 */
export function buildScheduleBWatchlist(
  donations: readonly DonationLike[] | null | undefined,
  options: BuildScheduleBOptions = {},
): ScheduleBWatchlist {
  const asOf = options.asOf ?? new Date();
  const year = options.year ?? asOf.getUTCFullYear();
  const nearThreshold = options.nearThreshold ?? SCHEDULE_B_NEAR_THRESHOLD;
  const discloseThreshold = options.discloseThreshold ?? SCHEDULE_B_DISCLOSE_THRESHOLD;

  const byDonor = new Map<
    string,
    {
      key: string;
      name: string;
      email: string;
      yearTotal: number;
      gifts: ScheduleBGift[];
    }
  >();
  let countedGifts = 0;
  let excludedGifts = 0;

  (donations || []).forEach((raw, index) => {
    const status = String(raw?.status || '')
      .trim()
      .toLowerCase();
    if (!COUNTABLE.has(status)) {
      excludedGifts += 1;
      return;
    }
    const date = giftDate(raw);
    if (giftYear(date, year) !== year) {
      excludedGifts += 1;
      return;
    }
    countedGifts += 1;
    const key = donorKey(raw);
    let donor = byDonor.get(key);
    if (!donor) {
      donor = {
        key,
        name: String(raw.donor_name || raw.funder_name || '').trim() || 'Anonymous',
        email: String(raw.donor_email || '').trim(),
        yearTotal: 0,
        gifts: [],
      };
      byDonor.set(key, donor);
    }
    const amount = asAmount(raw.amount);
    donor.yearTotal += amount;
    donor.gifts.push({
      id: String(raw.id || `gift-${index}`),
      amount,
      date,
    });
    if (!donor.email && raw.donor_email) donor.email = String(raw.donor_email).trim();
    if (donor.name === 'Anonymous') {
      const named = String(raw.donor_name || raw.funder_name || '').trim();
      if (named) donor.name = named;
    }
  });

  const donors: ScheduleBDonor[] = [...byDonor.values()]
    .map((d) => {
      const gifts = [...d.gifts].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
      return {
        key: d.key,
        name: d.name,
        email: d.email,
        yearTotal: d.yearTotal,
        giftCount: gifts.length,
        band: bandFor(d.yearTotal, nearThreshold, discloseThreshold),
        gifts,
      };
    })
    .filter((d) => d.band !== 'below')
    .sort((a, b) => {
      if (a.band !== b.band) return a.band === 'disclose' ? -1 : 1;
      return b.yearTotal - a.yearTotal;
    });

  return {
    year,
    discloseThreshold,
    nearThreshold,
    donors,
    discloseCount: donors.filter((d) => d.band === 'disclose').length,
    nearCount: donors.filter((d) => d.band === 'near').length,
    countedGifts,
    excludedGifts,
  };
}
