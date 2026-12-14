/**
 * Data spine for the Mailers surface: the merged donor list (same pipeline as
 * the Directory), the org's saved segments, and the attention buckets — plus
 * the pure resolution of an audience choice into concrete donors.
 */
import { useEffect, useMemo, useState } from 'react';
import { listDonorSegments, type DonorSegment } from '@api';
import { computeOrgCadenceDays } from '@lib/algorithms/donorReadiness';
import { useDonorList } from '../hooks/useDonorList';
import { computeAttention, type AttentionBuckets } from '../donor-attention/attentionSignals';
import { matchesStoredSegment } from '../donor-segment-chips/segmentMatch';
import type { DonorFilterContext } from '../donor-segment-builder/helpers';
import { useFiscalYearStartMonth } from '../donor-segment-builder/useFiscalYearStartMonth';
import type { MailerDonor } from './mailerModel';

export type BucketKey = 'thankYous' | 'lapsing' | 'newDonors';

export const BUCKET_LABELS: Record<BucketKey, string> = {
  thankYous: 'Gave recently (say thank you)',
  lapsing: 'Going quiet (reach out)',
  newDonors: 'New donors (welcome)',
};

export type MailerAudience =
  | { type: 'all' }
  | { type: 'segment'; segment: DonorSegment }
  | { type: 'bucket'; bucket: BucketKey };

export function audienceLabelOf(audience: MailerAudience): string {
  if (audience.type === 'all') return 'All donors';
  if (audience.type === 'segment') return `Segment: ${audience.segment.name}`;
  return BUCKET_LABELS[audience.bucket];
}

/**
 * Resolve an audience choice into donors (before email eligibility).
 *
 * A saved-segment audience persists its criteria as `definition.filters` (the
 * builder saves `{ filters, count }`), so the matcher receives `definition.filters`
 * rather than the wrapper — handing the whole `definition` to `matchesStoredSegment`
 * reads no recognized filter keys and silently matches every donor. The
 * optional `context` threads the org's fiscal year so a LYBUNT/SYBUNT segment
 * audience is anchored to the same year the builder uses.
 */
export function donorsForAudience(
  audience: MailerAudience,
  donors: MailerDonor[],
  buckets: AttentionBuckets,
  context: DonorFilterContext = {},
): MailerDonor[] {
  if (audience.type === 'all') return donors;
  if (audience.type === 'bucket') return buckets[audience.bucket];
  const def = (audience.segment.definition ?? {}) as { filters?: Record<string, unknown> };
  return donors.filter((d) => matchesStoredSegment(d, def.filters ?? {}, context));
}

export function useMailerData(nonprofitId: string | undefined, donations: unknown[]) {
  const { donors, loading: donorsLoading } = useDonorList(nonprofitId, donations);
  const fiscalYearStartMonth = useFiscalYearStartMonth(nonprofitId);
  const [segments, setSegments] = useState<DonorSegment[]>([]);
  const [segmentsLoading, setSegmentsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setSegmentsLoading(false);
      return undefined;
    }
    (async () => {
      const { data } = await listDonorSegments(nonprofitId);
      if (!cancelled) {
        setSegments(data);
        setSegmentsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const buckets = useMemo(() => {
    const cadence = computeOrgCadenceDays(donors);
    return computeAttention(donors, cadence);
  }, [donors]);

  return {
    donors: donors as MailerDonor[],
    loading: donorsLoading,
    segments,
    segmentsLoading,
    buckets,
    fiscalYearStartMonth,
  };
}
