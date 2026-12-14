/**
 * The stewardship signal computation lives in `@lib/donorAttentionSignals`
 * since D1.8d: the dashboard entry needs the count for the Donors rail badge,
 * and a runtime import from this feature dragged the whole Donors chunk onto
 * every cold load. This file keeps the feature's own callers unchanged and
 * adds the Board 10 `rising` ("Quietly becoming major") bucket for Today.
 */
import {
  computeReadiness,
  type ReadinessDonor,
  type ReadinessFlag,
} from '@lib/algorithms/donorReadiness';
import {
  computeAttention,
  type AttentionBuckets,
  type AttentionDonor,
  type AttentionDonorInput,
  type SurfacedFlag,
} from '@lib/donorAttentionSignals';

export { computeAttention, type AttentionBuckets, type AttentionDonor, type SurfacedFlag };

const MS_PER_DAY = 1000 * 60 * 60 * 24;

function daysBetween(iso: string | null | undefined, now: Date): number | null {
  if (!iso) return null;
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return null;
  return Math.floor((now.getTime() - t) / MS_PER_DAY);
}

function isAtRiskOrLapsed(donor: AttentionDonorInput): boolean {
  const level = donor?.affinity?.riskLevel;
  return level === 'at-risk' || level === 'at_risk' || level === 'lapsed';
}

function topFlag(flags: ReadinessFlag[]): SurfacedFlag {
  if (flags.length === 0) return null;
  return [...flags].sort((a, b) => a.priority - b.priority)[0];
}

/**
 * Board 10's third Today question: "Quietly becoming major" (`rising`).
 *
 * Surfaces active repeat supporters who have given at least twice, whose last
 * gift is within the active cadence window (not lapsing or lapsed), and who
 * show growing gift sizes, recurring eligibility (3+ gifts), or $1,000+ in
 * cumulative giving.
 */
export function computeRisingDonors(
  donors: AttentionDonorInput[] = [],
  orgCadenceDays = 90,
  now: Date = new Date(),
): AttentionDonor[] {
  const cadence = orgCadenceDays > 0 ? orgCadenceDays : 90;
  const activeCeilingDays = Math.max(Math.round(cadence * 1.5), 180);

  return (donors || [])
    .map((d) => {
      const flags = computeReadiness(d as ReadinessDonor, { orgCadenceDays: cadence, now });
      return {
        ...d,
        daysSinceLastGift: daysBetween(d?.lastGift, now),
        flags,
      };
    })
    .filter((d) => {
      const gifts = d.giftCount || 0;
      if (gifts < 2) return false;
      if (d.daysSinceLastGift == null || d.daysSinceLastGift > activeCeilingDays) return false;
      const hasLapseFlag = d.flags.some((f) => f.kind === 'lapse_risk');
      if (hasLapseFlag || isAtRiskOrLapsed(d)) return false;
      const hasGrowthOrRecurring = d.flags.some(
        (f) => f.kind === 'upgrade_ready' || f.kind === 'recurring_eligible',
      );
      return hasGrowthOrRecurring || gifts >= 3 || (d.totalGiven || 0) >= 1000;
    })
    .sort((a, b) => (b.totalGiven || 0) - (a.totalGiven || 0))
    .map((d) => {
      const matched = topFlag(
        d.flags.filter((f) => f.kind === 'upgrade_ready' || f.kind === 'recurring_eligible'),
      );
      const readiness: SurfacedFlag = matched ?? {
        kind: 'upgrade_ready',
        label: 'Quietly becoming major',
        reason: `${d.giftCount || 0} gifts totaling $${Math.round(d.totalGiven || 0).toLocaleString()}`,
        priority: 3,
      };
      return {
        ...d,
        readiness,
      };
    });
}
