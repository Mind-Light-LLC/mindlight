/**
 * Pure stewardship signal computation for the donor portal. No React.
 *
 * Groups donors into three compassionate buckets:
 *   - thankYous:  gave recently, worth acknowledging
 *   - lapsing:    gone quiet relative to THIS org's own cadence, worth a warm check-in
 *   - newDonors:  gave for the first time recently, worth a welcome
 *
 * The worklist is org-calibrated and explainable: 'lapsing' is grounded in the
 * organization's own typical inter-gift cadence (computeOrgCadenceDays) rather
 * than absolute days, and every surfaced donor carries a readiness flag with a
 * plain-English reason so the human sees WHY it surfaced.
 *
 * RECORDED GIFTS ONLY. Every bucket requires at least one recorded gift
 * (giftCount > 0). CRM contacts without gift rows used to reach the thank-you
 * bucket through a fabricated lastGift (the contact row's created_at), which
 * filled Today with "Gave $0 lifetime, last gift 5 days ago" rows; a person
 * with no recorded gift has nothing to be thanked, welcomed, or win back FOR.
 */

import {
  computeReadiness,
  type ReadinessDonor,
  type ReadinessFlag,
} from '@lib/algorithms/donorReadiness';

const MS_PER_DAY = 1000 * 60 * 60 * 24;

/** A readiness flag surfaced alongside a donor, or null when none applies. */
export type SurfacedFlag = ReadinessFlag | null;

export interface AttentionDonorInput extends ReadinessDonor {
  id?: unknown;
  name?: string;
  totalGiven?: number;
  donationIds?: unknown[];
  latestUnthankedDonationId?: unknown;
  affinity?: { riskLevel?: string | null } | null;
  [key: string]: unknown;
}

export interface AttentionDonor extends AttentionDonorInput {
  daysSinceLastGift: number | null;
  /** The readiness flag (label + plain-English reason) that surfaced this row. */
  readiness: SurfacedFlag;
}

export interface AttentionBuckets {
  thankYous: AttentionDonor[];
  lapsing: AttentionDonor[];
  newDonors: AttentionDonor[];
}

function daysBetween(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / MS_PER_DAY);
}

function isAtRisk(donor: AttentionDonorInput): boolean {
  const level = donor?.affinity?.riskLevel;
  // Support both the spec's 'at_risk' and the engine's actual 'at-risk'.
  return level === 'at-risk' || level === 'at_risk';
}

/** Pick the highest-priority (lowest priority number) flag, or null. */
function topFlag(flags: ReadinessFlag[]): SurfacedFlag {
  if (flags.length === 0) return null;
  return [...flags].sort((a, b) => a.priority - b.priority)[0];
}

/**
 * Group donors into the three stewardship buckets, org-calibrated on the
 * organization's own cadence. `orgCadenceDays` is computed once by the caller
 * (via computeOrgCadenceDays over the full donor list) and threaded in so every
 * donor is judged against the same, org-specific rhythm. `now` is the instant
 * every "days since" is measured from; production leaves it on the real clock.
 */
export function computeAttention(
  donors: AttentionDonorInput[] = [],
  orgCadenceDays = 90,
  now: Date = new Date(),
): AttentionBuckets {
  const cadence = orgCadenceDays > 0 ? orgCadenceDays : 90;

  const withSignals = (donors || []).map((d) => {
    const flags = computeReadiness(d as ReadinessDonor, { orgCadenceDays: cadence, now });
    return {
      ...d,
      daysSinceLastGift: daysBetween(d?.lastGift, now),
      flags,
    };
  });

  const thankYous: AttentionDonor[] = withSignals
    .filter(
      (d) => (d.giftCount || 0) > 0 && d.daysSinceLastGift != null && d.daysSinceLastGift <= 21,
    )
    .sort((a, b) => (a.daysSinceLastGift ?? 0) - (b.daysSinceLastGift ?? 0))
    .map((d) => ({
      ...d,
      // Prefer a "second-gift window" nudge for one-time givers; else growth/recurring.
      readiness: topFlag(d.flags.filter((f: ReadinessFlag) => f.kind !== 'lapse_risk')),
    }));

  const lapsing: AttentionDonor[] = withSignals
    .filter((d) => {
      // Org-calibrated: a repeat donor past their own cadence (the lapse_risk flag),
      // or one the affinity engine already marks at-risk. Never a giftless contact.
      if ((d.giftCount || 0) === 0) return false;
      const hasLapseFlag = d.flags.some((f: ReadinessFlag) => f.kind === 'lapse_risk');
      return hasLapseFlag || isAtRisk(d);
    })
    .sort((a, b) => (b.totalGiven || 0) - (a.totalGiven || 0))
    .map((d) => {
      const lapse = d.flags.find((f: ReadinessFlag) => f.kind === 'lapse_risk');
      // Fall back to a synthesized reason when the row surfaced purely via affinity.
      const readiness: SurfacedFlag =
        lapse ??
        (isAtRisk(d)
          ? {
              kind: 'lapse_risk',
              label: 'Going quiet',
              reason:
                d.daysSinceLastGift != null
                  ? `${d.daysSinceLastGift} days since last gift`
                  : 'Flagged as at-risk by giving pattern',
              priority: 2,
            }
          : null);
      return { ...d, readiness };
    });

  const newDonors: AttentionDonor[] = withSignals
    .filter((d) => {
      if ((d.giftCount || 0) !== 1) return false;
      const firstDays = daysBetween(d?.firstGift, now);
      return firstDays != null && firstDays <= 45;
    })
    .sort((a, b) => new Date(b.firstGift || 0).getTime() - new Date(a.firstGift || 0).getTime())
    .map((d) => ({
      ...d,
      readiness: topFlag(d.flags.filter((f: ReadinessFlag) => f.kind === 'second_gift')),
    }));

  return { thankYous, lapsing, newDonors };
}
