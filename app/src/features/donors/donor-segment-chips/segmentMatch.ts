/**
 * Apply a *stored* donor-segment definition to a directory donor.
 *
 * Segments persist their `filters` as JSON, and JSON has no `Infinity` — an
 * open upper bound (`[1000, Infinity]`) serializes to `[1000, null]`. Feeding
 * that straight into `donorMatchesFilters` would compare against `null` (coerced
 * to 0) and silently drop everyone. So we normalize the stored payload back into
 * a full, well-formed filter object (defaults merged, null upper-bounds restored
 * to `Infinity`) before reusing the exact same matcher the builder uses.
 */
import { DEFAULT_FILTERS } from '../donor-segment-builder/constants';
import { donorMatchesFilters, type DonorFilterContext } from '../donor-segment-builder/helpers';
import type { GivingRecencyFilter } from '@lib/fiscalYear';

type Range = [number, number];

export interface NormalizedSegmentFilters {
  amountRange: Range;
  giftCountRange: Range;
  recencyDays: Range;
  sources: string[];
  affinityTiers: string[];
  riskLevels: string[];
  hasCampaign: boolean | null;
  hasEmail: boolean | null;
  /**
   * Fiscal-year giving status (LYBUNT / SYBUNT / "gave this year"). Persisted
   * by the builder's FiscalYearSection and re-applied here, so a saved
   * LYBUNT/SYBUNT segment keeps its criterion on the chips/mailer/builder-
   * reopen paths. `null` means no fiscal-year filter (matches anyone).
   */
  givingRecency: GivingRecencyFilter;
}

/** Restore a range, turning a JSON-serialized `null` upper bound back into an
 *  open (`Infinity`) bound so an "and above" segment keeps matching. */
const normalizeRange = (raw: unknown, fallback: Range): Range => {
  if (!Array.isArray(raw) || raw.length < 2) return fallback;
  const lo = typeof raw[0] === 'number' ? raw[0] : fallback[0];
  const hi = typeof raw[1] === 'number' ? raw[1] : Infinity;
  return [lo, hi];
};

const asStringArray = (raw: unknown): string[] =>
  Array.isArray(raw) ? raw.filter((v): v is string => typeof v === 'string') : [];

const asTriState = (raw: unknown): boolean | null => (raw === true || raw === false ? raw : null);

const GIVING_RECENCY_VALUES = ['lybunt', 'sybunt', 'current'] as const;

/**
 * Coerce a persisted `givingRecency` into a usable filter value. Stored
 * segments round-trip the exact string the builder set (`'lybunt' | 'sybunt' |
 * 'current'`); anything else (missing, mistyped, or a future value the code on
 * disk doesn't know yet) normalizes to `null` so the segment matches as if no
 * fiscal-year criterion were set, rather than comparing against an unknown
 * string and silently excluding every donor.
 */
const asGivingRecency = (raw: unknown): GivingRecencyFilter =>
  typeof raw === 'string' && (GIVING_RECENCY_VALUES as readonly string[]).includes(raw)
    ? (raw as GivingRecencyFilter)
    : null;

export const normalizeStoredFilters = (
  stored: Record<string, unknown> | null | undefined,
): NormalizedSegmentFilters => {
  const f = stored ?? {};
  return {
    amountRange: normalizeRange(f.amountRange, DEFAULT_FILTERS.amountRange as Range),
    giftCountRange: normalizeRange(f.giftCountRange, DEFAULT_FILTERS.giftCountRange as Range),
    recencyDays: normalizeRange(f.recencyDays, DEFAULT_FILTERS.recencyDays as Range),
    sources: asStringArray(f.sources),
    affinityTiers: asStringArray(f.affinityTiers),
    riskLevels: asStringArray(f.riskLevels),
    hasCampaign: asTriState(f.hasCampaign),
    hasEmail: asTriState(f.hasEmail),
    givingRecency: asGivingRecency(f.givingRecency),
  };
};

/** Directory-donor shape the matcher reads (superset-tolerant). */
export interface SegmentMatchDonor {
  totalGiven?: number;
  giftCount?: number;
  lastGift?: string | null;
  sources?: string[];
  campaigns?: string[];
  email?: string;
  affinity?: { tier?: string; riskLevel?: string };
}

/**
 * True when the donor satisfies the stored segment's (normalized) criteria.
 *
 * The optional `context` carries org-level inputs a donor row does not own —
 * notably `fiscalYearStartMonth`, which LYBUNT/SYBUNT are anchored to. Callers
 * resolve it from the org's fiscal-year setting via `normalizeFiscalStartMonth`
 * and pass it here so chips-path matches agree with the builder instead of
 * silently assuming a calendar year. Omitting it defaults to January, matching
 * the builder's own default; pass the real value at every call site that can.
 */
export const matchesStoredSegment = (
  donor: SegmentMatchDonor,
  storedFilters: Record<string, unknown> | null | undefined,
  context: DonorFilterContext = {},
): boolean => donorMatchesFilters(donor, normalizeStoredFilters(storedFilters), context);

export interface StoredSegmentStats {
  count: number;
  totalGiving: number;
}

export const countStoredSegment = (
  donors: readonly SegmentMatchDonor[],
  storedFilters: Record<string, unknown> | null | undefined,
  context: DonorFilterContext = {},
): StoredSegmentStats => {
  const normalized = normalizeStoredFilters(storedFilters);
  let count = 0;
  let totalGiving = 0;
  for (const donor of donors) {
    if (donorMatchesFilters(donor, normalized, context)) {
      count += 1;
      totalGiving += donor.totalGiven ?? 0;
    }
  }
  return { count, totalGiving };
};

const RECENCY_SENTENCES: Record<string, string> = {
  lybunt: 'Gave last fiscal year, nothing this one',
  sybunt: 'Gave some prior fiscal year, nothing this one',
  current: 'Gave this fiscal year',
};

const rangeSentence = ([lo, hi]: Range, unit: string, money = false): string | null => {
  if (lo <= 0 && hi === Infinity) return null;
  const fmt = (n: number) => (money ? `$${n.toLocaleString()}` : String(n));
  if (lo > 0 && hi === Infinity) return money ? `Gave ${fmt(lo)} or more, ever` : `${lo}+ ${unit}`;
  if (lo > 0 && hi < Infinity) return `${fmt(lo)} to ${fmt(hi)} ${unit}`;
  return `Up to ${fmt(hi)} ${unit}`;
};

export const describeStoredSegment = (
  storedFilters: Record<string, unknown> | null | undefined,
): string => {
  const f = normalizeStoredFilters(storedFilters);
  const clauses = [
    f.givingRecency ? RECENCY_SENTENCES[f.givingRecency] : null,
    rangeSentence(f.amountRange, 'lifetime', true),
    f.giftCountRange[0] === 1 && f.giftCountRange[1] === 1
      ? '1 gift recorded'
      : rangeSentence(f.giftCountRange, 'gifts recorded'),
    f.recencyDays[0] > 0 && f.recencyDays[1] === Infinity
      ? `No gift in ${f.recencyDays[0]}+ days`
      : rangeSentence(f.recencyDays, 'days since last gift'),
    f.affinityTiers.length ? `Affinity: ${f.affinityTiers.join(', ')}` : null,
    f.riskLevels.length ? `Risk: ${f.riskLevels.join(', ')}` : null,
    f.sources.length ? `Source: ${f.sources.join(', ')}` : null,
  ].filter(Boolean);

  return clauses.length > 0 ? clauses.join(' · ') : 'All donors in the directory';
};
