/**
 * Donor Reports: the three derived series.
 *
 * Retention, lapsed (LYBUNT / SYBUNT) and year-end statements are all folds
 * over the per-donor giving histories `reportsModel.aggregateDonorGiving`
 * produces. They live apart from that file so the aggregation can be tested
 * once and the definitions can be read on their own, which matters because
 * every one of these three has a vendor definition a user will check us against.
 *
 * `currentYear` is a PARAMETER, never `new Date().getFullYear()` read inside a
 * derivation. LYBUNT is a statement about the calendar, so the calendar has to
 * be an input the tests can pin.
 */

import { giftYearOf, type DonorGiving } from './reportsModel';

/** One year of the retention table. */
export interface RetentionYear {
  year: number;
  /** Distinct donors who gave in this year. */
  donors: number;
  gifts: number;
  total: number;
  /** Donors active in the PRIOR year, the retention denominator. */
  priorYearDonors: number;
  /** Prior-year donors who gave again in this year. */
  retained: number;
  /** `retained / priorYearDonors`, or null when there is no prior year here. */
  retentionRate: number | null;
  /** Donors whose first recorded gift anywhere is in this year. */
  newDonors: number;
  /** Prior-year donors who did NOT give in this year. */
  lapsed: number;
  /** True when this is the calendar year still in progress. */
  partialYear: boolean;
}

export interface RetentionReport {
  /** Most recent year first. */
  years: RetentionYear[];
  /** Years that have a prior year to be retained from. The sample size. */
  transitions: number;
  totalGifts: number;
}

/** Every calendar year that carries at least one gift, most recent first. */
export function giftYearsPresent(donors: readonly DonorGiving[]): number[] {
  const years = new Set<number>();
  donors.forEach((donor) => donor.years.forEach((year) => years.add(year)));
  return [...years].sort((a, b) => b - a);
}

/**
 * Year-over-year retention.
 *
 * Retention rate is the share of ONE year's donors who gave again the NEXT
 * year, so the first year present has no rate rather than a zero: a zero there
 * would read as "nobody came back" when the truth is "there is nothing before
 * this to come back from".
 */
export function buildRetention(
  donors: readonly DonorGiving[],
  currentYear: number,
): RetentionReport {
  const years = giftYearsPresent(donors)
    .slice()
    .sort((a, b) => a - b);
  const firstYearOf = new Map<string, number>();
  donors.forEach((donor) => {
    const earliest = [...donor.years].sort((a, b) => a - b)[0];
    if (earliest != null) firstYearOf.set(donor.key, earliest);
  });

  let totalGifts = 0;
  const rows: RetentionYear[] = years.map((year) => {
    const active = donors.filter((donor) => donor.years.has(year));
    const prior = donors.filter((donor) => donor.years.has(year - 1));
    const retained = active.filter((donor) => donor.years.has(year - 1)).length;
    const gifts = active.reduce(
      (sum, donor) => sum + donor.gifts.filter((gift) => gift.year === year).length,
      0,
    );
    const total = active.reduce(
      (sum, donor) =>
        sum +
        donor.gifts.filter((gift) => gift.year === year).reduce((s, gift) => s + gift.amount, 0),
      0,
    );
    totalGifts += gifts;
    return {
      year,
      donors: active.length,
      gifts,
      total,
      priorYearDonors: prior.length,
      retained,
      retentionRate: prior.length > 0 ? retained / prior.length : null,
      newDonors: active.filter((donor) => firstYearOf.get(donor.key) === year).length,
      lapsed: prior.filter((donor) => !donor.years.has(year)).length,
      partialYear: year === currentYear,
    };
  });

  return {
    years: rows.slice().reverse(),
    transitions: rows.filter((row) => row.retentionRate !== null).length,
    totalGifts,
  };
}

export type LapsedMode = 'lybunt' | 'sybunt';

/** One row of the lapsed list. */
export interface LapsedDonor {
  key: string;
  name: string;
  email: string;
  donorId?: string | null;
  lifetimeTotal: number;
  giftCount: number;
  lastGift: string | null;
  lastGiftYear: number | null;
}

/**
 * LYBUNT and SYBUNT, the two lapsed reports every donor CRM ships.
 *
 * LYBUNT: gave during LAST calendar year, nothing this calendar year.
 * SYBUNT: gave in ANY prior year, nothing this calendar year. SYBUNT is a
 * superset of LYBUNT by definition, which is stated in the UI because a user
 * who expects them to be disjoint will read the second count as wrong.
 *
 * Sorted by lifetime giving descending: the point of the list is who to call
 * first, and lifetime giving is the only ranking this data can honestly carry.
 */
export function buildLapsed(
  donors: readonly DonorGiving[],
  currentYear: number,
  mode: LapsedMode,
): LapsedDonor[] {
  return donors
    .filter((donor) => {
      if (donor.years.has(currentYear)) return false;
      if (mode === 'lybunt') return donor.years.has(currentYear - 1);
      return [...donor.years].some((year) => year < currentYear);
    })
    .map((donor) => ({
      key: donor.key,
      name: donor.name,
      email: donor.email,
      donorId: donor.donorId ?? null,
      lifetimeTotal: donor.lifetimeTotal,
      giftCount: donor.giftCount,
      lastGift: donor.lastGift,
      lastGiftYear: giftYearOf(donor.lastGift),
    }))
    .sort((a, b) => b.lifetimeTotal - a.lifetimeTotal || a.name.localeCompare(b.name));
}

/** One donor's giving inside one calendar year. */
export interface DonorStatement {
  key: string;
  name: string;
  email: string;
  year: number;
  total: number;
  giftCount: number;
  firstGift: string | null;
  lastGift: string | null;
  gifts: { id: string; date: string | null; amount: number; designation: string }[];
}

/**
 * Every donor who gave in `year`, with that year's gifts itemized.
 *
 * Deliberately scoped to the year: a year-end statement that quietly included a
 * December-31 gift from the prior year is the failure this function exists to
 * make impossible, which is why the year comes off the date string.
 */
export function buildStatements(donors: readonly DonorGiving[], year: number): DonorStatement[] {
  return donors
    .map((donor) => {
      const gifts = donor.gifts.filter((gift) => gift.year === year);
      const dated = gifts.map((gift) => gift.date).filter((date): date is string => Boolean(date));
      return {
        key: donor.key,
        name: donor.name,
        email: donor.email,
        year,
        total: gifts.reduce((sum, gift) => sum + gift.amount, 0),
        giftCount: gifts.length,
        firstGift: dated.length ? dated.slice().sort()[0] : null,
        lastGift: dated.length ? dated.slice().sort()[dated.length - 1] : null,
        gifts: gifts.map((gift) => ({
          id: gift.id,
          date: gift.date,
          amount: gift.amount,
          designation: gift.designation,
        })),
      };
    })
    .filter((statement) => statement.giftCount > 0)
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
}
