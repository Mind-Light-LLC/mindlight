import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveDuplicateMerge,
  listCrmMergeAudit,
  reverseDuplicateMerge,
  type CrmMergeAuditRow,
} from '@api';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { DonorDuplicateMergeQueue, type DuplicateMergeCandidate } from './DonorDuplicateMergeQueue';

export interface DuplicateDonorInput {
  id: string;
  crmContactId?: string;
  name?: string | null;
  email?: string | null;
  phone?: string | null;
  giftCount?: number | null;
}

function normalizeKey(value?: string | null): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

/**
 * Derives possible duplicate donor contact pairs from donor rows.
 * Strictly scopes all records to `crm_contacts` (never program beneficiaries).
 */
export function buildDuplicateCandidates(
  donors: ReadonlyArray<DuplicateDonorInput>,
  mergedIds: ReadonlySet<string>,
): DuplicateMergeCandidate[] {
  const candidates: DuplicateMergeCandidate[] = [];
  const seenPairs = new Set<string>();
  const eligible = donors.filter((d) => {
    const contactId = d.crmContactId || d.id;
    return Boolean(contactId) && !mergedIds.has(contactId);
  });

  for (let i = 0; i < eligible.length; i += 1) {
    const left = eligible[i];
    const leftId = left.crmContactId || left.id;
    const leftName = normalizeKey(left.name);
    const leftEmail = normalizeKey(left.email);

    for (let j = i + 1; j < eligible.length; j += 1) {
      const right = eligible[j];
      const rightId = right.crmContactId || right.id;
      if (leftId === rightId) continue;

      const reasons: string[] = [];
      let score = 0;
      const rightName = normalizeKey(right.name);
      const rightEmail = normalizeKey(right.email);

      if (leftEmail && rightEmail && leftEmail === rightEmail) {
        reasons.push('Same email address');
        score = Math.max(score, 0.96);
      }
      if (leftName && rightName && leftName === rightName) {
        reasons.push('Matching donor name');
        score = Math.max(score, reasons.length > 1 ? 0.98 : 0.86);
      }

      if (reasons.length === 0) continue;
      const pairKey = [leftId, rightId].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      candidates.push({
        id: pairKey,
        entityKind: 'contact',
        confidenceScore: score,
        matchReasons: reasons,
        survivor: {
          id: leftId,
          displayName: left.name || left.email || 'Donor record',
          email: left.email ?? null,
          phone: left.phone ?? null,
          giftCount: left.giftCount ?? null,
          recordSource: 'crm_contacts',
        },
        duplicate: {
          id: rightId,
          displayName: right.name || right.email || 'Duplicate donor',
          email: right.email ?? null,
          phone: right.phone ?? null,
          giftCount: right.giftCount ?? null,
          recordSource: 'crm_contacts',
        },
      });
    }
  }
  return candidates;
}

export function ConnectedDuplicateMergeQueue({
  nonprofitId,
  approvedByUserId,
  donors = [],
}: {
  nonprofitId?: string;
  approvedByUserId?: string;
  donors?: ReadonlyArray<DuplicateDonorInput>;
}): JSX.Element {
  const workspace = useWorkspaceData();
  const actorUserId = approvedByUserId ?? workspace.user?.id ?? '';
  const [auditHistory, setAuditHistory] = useState<CrmMergeAuditRow[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setAuditHistory([]);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void listCrmMergeAudit(nonprofitId)
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setError(res.error.message || 'Could not load duplicate review queue.');
          setAuditHistory([]);
        } else {
          setAuditHistory(res.data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Could not load duplicate review queue.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, attempt]);

  const mergedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of auditHistory) {
      if (row.merged_contact_id) ids.add(row.merged_contact_id);
      if (row.merged_organization_id) ids.add(row.merged_organization_id);
    }
    return ids;
  }, [auditHistory]);

  const candidates = useMemo(
    () => buildDuplicateCandidates(donors, mergedIds),
    [donors, mergedIds],
  );

  const handleApproveMerge = useCallback(
    async (candidate: DuplicateMergeCandidate, reason: string) => {
      if (!nonprofitId) throw new Error('No organization selected.');
      const res = await approveDuplicateMerge({
        nonprofitId,
        entityKind: candidate.entityKind,
        survivorId: candidate.survivor.id,
        mergedId: candidate.duplicate.id,
        mergeReason: reason,
        fieldResolutions: {},
        mergedSnapshot: {
          display_name: candidate.duplicate.displayName,
          email: candidate.duplicate.email ?? null,
        },
        approvedByUserId: actorUserId,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Could not complete merge.');
      }
      setAttempt((n) => n + 1);
    },
    [nonprofitId, actorUserId],
  );

  const handleReverseMerge = useCallback(
    async (audit: CrmMergeAuditRow) => {
      if (!nonprofitId) throw new Error('No organization selected.');
      const res = await reverseDuplicateMerge({
        nonprofitId,
        auditId: audit.id,
        reversedByUserId: actorUserId,
      });
      if (res.error) {
        throw new Error(res.error.message || 'Could not restore merged record.');
      }
      setAttempt((n) => n + 1);
    },
    [nonprofitId, actorUserId],
  );

  return (
    <DonorDuplicateMergeQueue
      candidates={candidates}
      auditHistory={auditHistory}
      loading={loading}
      error={error}
      onRetry={() => setAttempt((n) => n + 1)}
      onApproveMerge={handleApproveMerge}
      onReverseMerge={handleReverseMerge}
    />
  );
}
