import type { AttentionDonorInput } from '@lib/donorAttentionSignals';
import { formatMoney, type DonorGiving } from '../../../donor-reports/reportsModel';
import type { CardGiving } from '../../data/DonorCardData';
import { GIFT_SIZE_LABELS, sizeOf } from './giftSizes';

export type YtdFilterKey = 'all' | 'major' | 'multiple';

export interface YtdGiftRow {
  id: string;
  donorKey: string;
  donorName: string;
  donorEmail: string;
  donorId: string | null;
  amount: number;
  date: string | null;
  designation: string;
  donorYtdTotal: number;
  donorYtdGiftCount: number;
  donorLifetimeTotal: number;
}

export interface YtdGivingSummary {
  year: number;
  raised: number;
  donorCount: number;
  giftCount: number;
  averageGift: number | null;
  priorYearTotal: number | null;
  comparisonText: string;
}

export interface GiftBandDonor {
  key: string;
  name: string;
  email: string;
  donorId: string | null;
  bandGiftCount: number;
  bandTotal: number;
  ytdTotal: number;
  lifetimeTotal: number;
  lifetimeGiftCount: number;
  lastBandGiftDate: string | null;
}

export type GiftBandIndex = 0 | 1 | 2;

export interface GiftBandTier {
  bandIndex: GiftBandIndex;
  label: (typeof GIFT_SIZE_LABELS)[GiftBandIndex];
  giftCount: number;
  donorCount: number;
  totalAmount: number;
  donors: GiftBandDonor[];
}

const MONTH_PREFIX = /^\d{4}-(\d{2})/;

function buildDirectoryLookup(peopleDonors: readonly AttentionDonorInput[]): {
  emailByName: Map<string, string>;
  idByKey: Map<string, string>;
} {
  const emailByName = new Map<string, string>();
  const idByKey = new Map<string, string>();
  for (const person of peopleDonors) {
    const nameKey = (person.name || '').trim().toLowerCase();
    const email = typeof person.email === 'string' ? person.email.trim() : '';
    const id = person.id != null ? String(person.id) : '';
    if (nameKey && email && !emailByName.has(nameKey)) {
      emailByName.set(nameKey, email);
    }
    if (email && id) idByKey.set(email.toLowerCase(), id);
    if (nameKey && id) idByKey.set(`name:${nameKey}`, id);
  }
  return { emailByName, idByKey };
}

function resolveDonorIdentity(
  donor: DonorGiving,
  lookup: ReturnType<typeof buildDirectoryLookup>,
): { email: string; donorId: string | null } {
  const nameKey = donor.name.trim().toLowerCase();
  const email = donor.email || (nameKey ? (lookup.emailByName.get(nameKey) ?? '') : '');
  const donorId =
    donor.donorId ??
    lookup.idByKey.get(donor.key) ??
    (email ? (lookup.idByKey.get(email.toLowerCase()) ?? null) : null);
  return { email, donorId };
}

/**
 * Chronological ledger of every counted gift received in `giving.year`,
 * sorted newest-first with donor YTD totals and contact email enrichment.
 */
export function buildYtdGiftLedger(
  giving: CardGiving,
  peopleDonors: readonly AttentionDonorInput[] = [],
): YtdGiftRow[] {
  const lookup = buildDirectoryLookup(peopleDonors);
  const rows: YtdGiftRow[] = [];

  for (const donor of giving.set.donors) {
    const ytdGifts = donor.gifts.filter((gift) => gift.year === giving.year);
    if (ytdGifts.length === 0) continue;
    const donorYtdTotal = ytdGifts.reduce((sum, gift) => sum + gift.amount, 0);
    const { email, donorId } = resolveDonorIdentity(donor, lookup);
    const donorName = donor.name.trim() || 'Anonymous';

    for (const gift of ytdGifts) {
      rows.push({
        id: gift.id,
        donorKey: donor.key,
        donorName,
        donorEmail: email,
        donorId,
        amount: gift.amount,
        date: gift.date,
        designation: gift.designation,
        donorYtdTotal,
        donorYtdGiftCount: ytdGifts.length,
        donorLifetimeTotal: donor.lifetimeTotal,
      });
    }
  }

  return rows.sort(
    (a, b) =>
      (b.date ?? '').localeCompare(a.date ?? '') ||
      b.amount - a.amount ||
      a.donorName.localeCompare(b.donorName),
  );
}

/** Filter YTD gift rows by search text and quick segment pill. */
export function filterYtdGiftLedger(
  rows: readonly YtdGiftRow[],
  query: string,
  filterKey: YtdFilterKey,
): YtdGiftRow[] {
  const needle = query.trim().toLowerCase();
  return rows.filter((row) => {
    if (filterKey === 'major' && row.amount < 1000) return false;
    if (filterKey === 'multiple' && row.donorYtdGiftCount < 2) return false;
    if (!needle) return true;
    return (
      row.donorName.toLowerCase().includes(needle) ||
      row.donorEmail.toLowerCase().includes(needle) ||
      row.designation.toLowerCase().includes(needle)
    );
  });
}

/** Summary strip metrics for `GivingYearPopup`, matching `GivingV8Face`. */
export function summarizeYtdGiving(giving: CardGiving, asOf: Date): YtdGivingSummary {
  const { year, thisYear } = giving;
  const nowRow = giving.retention.years.find((row) => row.year === year);
  const lastRow = giving.retention.years.find((row) => row.year === year - 1);
  const raised = nowRow?.total ?? 0;
  const donorCount = nowRow?.donors ?? 0;
  const giftCount = nowRow?.gifts ?? 0;
  const priorYearTotal = lastRow ? lastRow.total : null;

  const throughMonth = Math.max(0, Math.min(11, asOf.getMonth()));
  let priorYtd = 0;
  if (lastRow) {
    for (const donor of giving.set.donors) {
      for (const gift of donor.gifts) {
        if (gift.year !== year - 1) continue;
        const m = Number(MONTH_PREFIX.exec(gift.date ?? '')?.[1] ?? 0) - 1;
        if (m >= 0 && m <= throughMonth) priorYtd += gift.amount;
      }
    }
  }

  let comparisonText = `Nothing recorded in ${year - 1} to compare with`;
  if (lastRow) {
    if (priorYtd > 0 && raised >= priorYtd) {
      const pct = Math.round(((raised - priorYtd) / priorYtd) * 100);
      comparisonText = `Up ${pct}% vs ${year - 1} YTD (${formatMoney(lastRow.total)} in all of ${year - 1})`;
    } else if (priorYtd > 0) {
      const pct = Math.round(((priorYtd - raised) / priorYtd) * 100);
      comparisonText = `Down ${pct}% vs ${year - 1} YTD (${formatMoney(lastRow.total)} in all of ${year - 1})`;
    } else {
      comparisonText = `${formatMoney(lastRow.total)} raised in all of ${year - 1}`;
    }
  }

  return {
    year,
    raised,
    donorCount,
    giftCount,
    averageGift: thisYear.average,
    priorYearTotal,
    comparisonText,
  };
}

/**
 * Three gift-size bands (`$1,000 and up`, `$100 to $999`, `Under $100`) for `giving.year`,
 * ordered largest band first so fundraising operators start with major gifts.
 */
export function buildGiftSizeTiers(
  giving: CardGiving,
  peopleDonors: readonly AttentionDonorInput[] = [],
): GiftBandTier[] {
  const lookup = buildDirectoryLookup(peopleDonors);
  const bandOrder: readonly GiftBandIndex[] = [2, 1, 0];

  return bandOrder.map((bandIndex) => {
    let giftCount = 0;
    let totalAmount = 0;
    const donors: GiftBandDonor[] = [];

    for (const donor of giving.set.donors) {
      const ytdGifts = donor.gifts.filter((gift) => gift.year === giving.year);
      if (ytdGifts.length === 0) continue;
      const bandGifts = ytdGifts.filter((gift) => sizeOf(gift.amount) === bandIndex);
      if (bandGifts.length === 0) continue;

      const bandTotal = bandGifts.reduce((sum, gift) => sum + Math.max(0, gift.amount), 0);
      const ytdTotal = ytdGifts.reduce((sum, gift) => sum + gift.amount, 0);
      const dated = bandGifts
        .map((gift) => gift.date)
        .filter((date): date is string => Boolean(date))
        .sort();
      const { email, donorId } = resolveDonorIdentity(donor, lookup);

      giftCount += bandGifts.length;
      totalAmount += bandTotal;
      donors.push({
        key: donor.key,
        name: donor.name.trim() || 'Anonymous',
        email,
        donorId,
        bandGiftCount: bandGifts.length,
        bandTotal,
        ytdTotal,
        lifetimeTotal: donor.lifetimeTotal,
        lifetimeGiftCount: donor.giftCount,
        lastBandGiftDate: dated.length > 0 ? dated[dated.length - 1] : null,
      });
    }

    donors.sort(
      (a, b) =>
        b.bandTotal - a.bandTotal ||
        b.lifetimeTotal - a.lifetimeTotal ||
        a.name.localeCompare(b.name),
    );

    return {
      bandIndex,
      label: GIFT_SIZE_LABELS[bandIndex],
      giftCount,
      donorCount: donors.length,
      totalAmount,
      donors,
    };
  });
}

/** Highest non-empty band (`$1,000 and up` first), falling back to `$1,000 and up`. */
export function defaultGiftBandIndex(tiers: readonly GiftBandTier[]): GiftBandIndex {
  return tiers.find((tier) => tier.giftCount > 0)?.bandIndex ?? 2;
}
