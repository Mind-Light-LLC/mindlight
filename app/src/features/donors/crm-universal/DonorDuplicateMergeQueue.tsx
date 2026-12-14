import React, { useMemo, useState } from 'react';
import { GitMerge, RotateCcw, ShieldCheck } from 'lucide-react';
import { Badge } from '@components/ui';
import { GlassButton, GlassCard, GlassListRow } from '@components/ui/glass';
import { SurfaceState } from '@components/ui/SurfaceState';
import type { CrmMergeAuditRow, CrmMergeEntityKind } from '@api/domains/donors/crmUniversalApi';
import { DONORS_ACCENT } from '../donorsAccent';
import { formatDateOrNotRecorded } from './crmUniversalFormat';
import { MergeReviewModal } from './MergeReviewModal';
import styles from './crmUniversal.module.css';

export interface DuplicatePartySummary {
  id: string;
  displayName: string;
  email?: string | null;
  phone?: string | null;
  cityState?: string | null;
  giftCount?: number | null;
  /** Strictly guarded: records marked as beneficiary `people` are excluded. */
  recordSource?: 'crm_contacts' | 'crm_organizations' | 'people';
  isBeneficiary?: boolean;
}

export interface DuplicateMergeCandidate {
  id: string;
  entityKind: CrmMergeEntityKind;
  confidenceScore: number;
  matchReasons: string[];
  survivor: DuplicatePartySummary;
  duplicate: DuplicatePartySummary;
}

export interface DonorDuplicateMergeQueueProps {
  candidates: DuplicateMergeCandidate[];
  auditHistory: CrmMergeAuditRow[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  onApproveMerge: (candidate: DuplicateMergeCandidate, reason: string) => Promise<void> | void;
  onReverseMerge: (audit: CrmMergeAuditRow) => Promise<void> | void;
}

function isIsolatedDonorRecord(party: DuplicatePartySummary): boolean {
  return party.recordSource !== 'people' && !party.isBeneficiary;
}

/**
 * Approval-gated fuzzy duplicate merge queue with 1-click reversible un-merge.
 * Strictly isolated to donor contacts and institutional accounts; beneficiary
 * `people` records are automatically filtered out and never merged.
 */
export function DonorDuplicateMergeQueue({
  candidates,
  auditHistory,
  loading = false,
  error = null,
  onRetry,
  onApproveMerge,
  onReverseMerge,
}: DonorDuplicateMergeQueueProps): JSX.Element {
  const [reviewing, setReviewing] = useState<DuplicateMergeCandidate | null>(null);
  const [mergeReason, setMergeReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [reversingId, setReversingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const safeCandidates = useMemo(
    () =>
      candidates.filter(
        (pair) => isIsolatedDonorRecord(pair.survivor) && isIsolatedDonorRecord(pair.duplicate),
      ),
    [candidates],
  );

  const openReview = (candidate: DuplicateMergeCandidate) => {
    setActionError(null);
    setMergeReason(candidate.matchReasons.join(', ') || 'Confirmed duplicate donor record');
    setReviewing(candidate);
  };

  const handleConfirmMerge = async () => {
    if (!reviewing) return;
    const trimmed = mergeReason.trim();
    if (!trimmed) {
      setActionError('Enter a reason for this merge before approving.');
      return;
    }
    setActionError(null);
    setSubmitting(true);
    try {
      await onApproveMerge(reviewing, trimmed);
      setReviewing(null);
      setMergeReason('');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not complete merge.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleUndo = async (audit: CrmMergeAuditRow) => {
    setActionError(null);
    setReversingId(audit.id);
    try {
      await onReverseMerge(audit);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not reverse merge.');
    } finally {
      setReversingId(null);
    }
  };

  return (
    <GlassCard accent={DONORS_ACCENT} className={styles.panel} data-testid="donor-duplicate-queue">
      <div className={styles.headerRow}>
        <div className={styles.titleBlock}>
          <h2 className={styles.heading}>Duplicate donor review</h2>
          <p className={styles.subtitle}>
            Every merge requires staff approval and keeps a reversible snapshot.
          </p>
        </div>
        <Badge variant="info" size="sm">
          <span className={styles.tabular}>
            {safeCandidates.length} {safeCandidates.length === 1 ? 'pair' : 'pairs'} to review
          </span>
        </Badge>
      </div>

      <div className={styles.isolationNote}>
        <ShieldCheck size={14} aria-hidden />
        <span>
          Scoped strictly to donor records. Program participant and beneficiary records are never
          included in duplicate merges.
        </span>
      </div>

      {actionError && (
        <div role="alert" className={styles.errorBanner}>
          {actionError}
        </div>
      )}

      {loading ? (
        <SurfaceState
          state="loading"
          shape="rows"
          lines={3}
          label="Loading duplicate review queue"
        />
      ) : error ? (
        <SurfaceState
          state="error"
          title="Could not load duplicate review queue"
          message={error}
          retry={onRetry}
          retryLabel="Try again"
        />
      ) : (
        <>
          {safeCandidates.length === 0 ? (
            <SurfaceState
              state="empty"
              icon={GitMerge}
              title="No duplicate donor pairs waiting"
              description="When possible duplicate donor contacts or institutional accounts are detected, they will appear here for staff approval."
              size="card"
            />
          ) : (
            <div className={styles.listStack}>
              {safeCandidates.map((pair) => {
                const pct = Math.round(pair.confidenceScore * 100);
                return (
                  <GlassListRow
                    key={pair.id}
                    leading={<GitMerge size={16} aria-hidden />}
                    title={`${pair.survivor.displayName} + ${pair.duplicate.displayName}`}
                    subtitle={
                      <span className={styles.metaRow}>
                        <Badge variant={pct >= 85 ? 'warning' : 'neutral'} size="xs">
                          <span className={styles.tabular}>{pct}% match</span>
                        </Badge>
                        <span>
                          {pair.entityKind === 'organization' ? 'Institutional account' : 'Donor'}
                        </span>
                        {pair.matchReasons.length > 0 && (
                          <span>· {pair.matchReasons.join(', ')}</span>
                        )}
                      </span>
                    }
                    trailing={
                      <GlassButton
                        size="sm"
                        tone="accent"
                        accentHex={DONORS_ACCENT}
                        onClick={() => openReview(pair)}
                      >
                        Review and merge
                      </GlassButton>
                    }
                    data-testid={`duplicate-pair-${pair.id}`}
                  />
                );
              })}
            </div>
          )}

          <hr className={styles.sectionDivider} />

          <div className={styles.titleBlock}>
            <h3 className={styles.heading}>Recent merges</h3>
            <p className={styles.subtitle}>
              Restore a merged donor record in one click if two people were combined by mistake.
            </p>
          </div>

          {auditHistory.length === 0 ? (
            <p className={styles.subtitle}>No completed merges on record yet.</p>
          ) : (
            <div className={styles.listStack}>
              {auditHistory.map((audit) => {
                const isBusy = reversingId === audit.id;
                const snapshotName =
                  typeof audit.merged_snapshot?.display_name === 'string'
                    ? audit.merged_snapshot.display_name
                    : typeof audit.merged_snapshot?.name === 'string'
                      ? audit.merged_snapshot.name
                      : 'Merged record';
                return (
                  <GlassListRow
                    key={audit.id}
                    dense
                    title={snapshotName}
                    subtitle={
                      <span className={styles.metaRow}>
                        <span>{audit.merge_reason}</span>
                        <span className={styles.tabular}>
                          · {formatDateOrNotRecorded(audit.merged_at)}
                        </span>
                      </span>
                    }
                    trailing={
                      <GlassButton
                        size="sm"
                        tone="clear"
                        disabled={isBusy}
                        onClick={() => handleUndo(audit)}
                        data-testid={`undo-merge-${audit.id}`}
                      >
                        <RotateCcw size={13} aria-hidden />
                        <span>{isBusy ? 'Restoring...' : 'Undo merge'}</span>
                      </GlassButton>
                    }
                  />
                );
              })}
            </div>
          )}
        </>
      )}

      <MergeReviewModal
        candidate={reviewing}
        mergeReason={mergeReason}
        submitting={submitting}
        onChangeReason={setMergeReason}
        onClose={() => setReviewing(null)}
        onConfirm={handleConfirmMerge}
      />
    </GlassCard>
  );
}
