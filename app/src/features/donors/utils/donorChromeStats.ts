/**
 * Pure, React-free stats for the donor-workspace world-model header chip.
 *
 * Honest framing is the whole point: every field is computed from the real
 * aggregated donor base, and any datum that cannot be truthfully computed is
 * dropped (returned null / zero) rather than guessed. In particular the giving
 * cadence is only reported when the org actually has repeat giving to derive it
 * from — never the 90-day fallback that `computeOrgCadenceDays` returns for
 * thin data.
 */
import { computeOrgCadenceDays, type ReadinessDonor } from '@lib/algorithms/donorReadiness';

/** Minimal aggregated-donor shape the chip stats read (superset-tolerant). */
export interface DonorChromeStatsInput {
  giftCount?: number | null;
  firstGift?: string | null;
  lastGift?: string | null;
  sources?: Array<string | null | undefined> | null;
}

export interface DonorChromeStats {
  donorCount: number;
  /** Total gifts across the donor base (sum of per-donor gift counts). */
  giftCount: number;
  /** Distinct source labels present in the donor base. */
  sourceCount: number;
  /**
   * Median inter-gift cadence in days, or `null` when the org has no repeat
   * giving to compute it from — an honest drop, never a fallback guess.
   */
  cadenceDays: number | null;
}

/** True when this donor yields a real inter-gift interval (2+ gifts, valid,
 *  positive span) — the same precondition `computeOrgCadenceDays` needs. */
const hasComputableInterval = (d: DonorChromeStatsInput): boolean => {
  const gifts = d.giftCount ?? 0;
  if (gifts < 2 || !d.firstGift || !d.lastGift) return false;
  const first = new Date(d.firstGift).getTime();
  const last = new Date(d.lastGift).getTime();
  if (Number.isNaN(first) || Number.isNaN(last)) return false;
  return last - first > 0;
};

export const computeOrgChromeStats = (
  donors: DonorChromeStatsInput[] | null | undefined,
): DonorChromeStats => {
  const list = donors ?? [];
  const donorCount = list.length;
  const giftCount = list.reduce((sum, d) => sum + Math.max(0, d.giftCount ?? 0), 0);

  const sources = new Set<string>();
  for (const donor of list) {
    for (const source of donor.sources ?? []) {
      if (source) sources.add(String(source));
    }
  }

  const cadenceDays = list.some(hasComputableInterval)
    ? computeOrgCadenceDays(list as ReadinessDonor[])
    : null;

  return { donorCount, giftCount, sourceCount: sources.size, cadenceDays };
};

/**
 * Render the stats as honest, comma-free clauses joined by " · ", dropping any
 * clause whose datum is absent. Empty base → empty array (chip renders nothing).
 */
export const formatOrgChromeClauses = (stats: DonorChromeStats): string[] => {
  const clauses: string[] = [];
  if (stats.donorCount > 0) {
    clauses.push(
      `${stats.donorCount.toLocaleString()} ${stats.donorCount === 1 ? 'donor' : 'donors'}`,
    );
  }
  if (stats.giftCount > 0) {
    clauses.push(`${stats.giftCount.toLocaleString()} ${stats.giftCount === 1 ? 'gift' : 'gifts'}`);
  }
  if (stats.sourceCount > 0) {
    clauses.push(`${stats.sourceCount} ${stats.sourceCount === 1 ? 'source' : 'sources'}`);
  }
  if (stats.cadenceDays != null) {
    clauses.push(`giving cadence ${stats.cadenceDays} days`);
  }
  return clauses;
};
