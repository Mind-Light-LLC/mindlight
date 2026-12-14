/**
 * Expanded stencil model hook for the Universal CRM Duplicate Review Queue (`action-queue`).
 * Wires directly to `@api` (`listCrmMergeAudit`, `approveDuplicateMerge`, `reverseDuplicateMerge`)
 * with mandatory human confirmation before any merge or undo.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  approveDuplicateMerge,
  listCrmMergeAudit,
  reverseDuplicateMerge,
  type CrmMergeAuditRow,
} from '@api';
import { useAuth } from '@contexts/AuthContext';
import { clampStencilText } from '@features/widgets';
import type {
  ActionQueueModel,
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
} from '@features/widgets';
import {
  buildDuplicateCandidates,
  type DuplicateDonorInput,
} from '../../crm-universal/ConnectedDuplicateMergeQueue';
import { useDonorCardData, type DonorPeople } from '../data/DonorCardData';
import { useDonorPeople } from '../data/cardHost';

const MAX_DUP_ROWS = 30;

export function toDuplicateInputs(donors: DonorPeople['donors']): DuplicateDonorInput[] {
  return donors
    .filter((d) => d.id !== undefined && d.id !== null)
    .map((d) => ({
      id: String(d.id),
      name: typeof d.name === 'string' ? d.name : null,
      email: typeof d.email === 'string' ? d.email : null,
      phone: typeof d.phone === 'string' ? d.phone : null,
      giftCount: typeof d.giftCount === 'number' ? d.giftCount : null,
    }));
}

export function useDuplicateQueueExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const { nonprofitId } = useDonorCardData();
  const { people } = useDonorPeople();
  const { user } = useAuth();
  const actorUserId = user?.id ?? '';

  const [auditHistory, setAuditHistory] = useState<CrmMergeAuditRow[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setAuditHistory([]);
      setLoading(false);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    void listCrmMergeAudit(nonprofitId)
      .then((res) => {
        if (!alive) return;
        if (res.error) {
          setError(res.error.message || 'Could not load duplicate review queue.');
          setAuditHistory([]);
        } else {
          setAuditHistory(res.data);
        }
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (!alive) return;
        setError(err instanceof Error ? err.message : 'Could not load duplicate review queue.');
        setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId, attempt]);

  const mergedIds = useMemo(() => {
    const ids = new Set<string>();
    for (const row of auditHistory) {
      if (row.deleted_at) continue;
      if (row.merged_contact_id) ids.add(row.merged_contact_id);
      if (row.merged_organization_id) ids.add(row.merged_organization_id);
    }
    return ids;
  }, [auditHistory]);

  const candidates = useMemo(
    () => buildDuplicateCandidates(toDuplicateInputs(people.donors), mergedIds),
    [mergedIds, people.donors],
  );

  const latestReversible = useMemo(
    () => auditHistory.find((row) => !row.deleted_at) ?? null,
    [auditHistory],
  );

  const onAction = useCallback(
    async (ev: ExpandedActionEvent) => {
      if (!nonprofitId) return;
      if (ev.actionId === 'approve-merge' && ev.itemId) {
        const candidate = candidates.find((c) => c.id === ev.itemId);
        if (!candidate) return;
        setBusyId(candidate.id);
        setError(null);
        const res = await approveDuplicateMerge({
          nonprofitId,
          entityKind: candidate.entityKind,
          survivorId: candidate.survivor.id,
          mergedId: candidate.duplicate.id,
          mergeReason: candidate.matchReasons.join(', ') || 'Approved duplicate merge',
          fieldResolutions: {},
          mergedSnapshot: {
            display_name: candidate.duplicate.displayName,
            email: candidate.duplicate.email ?? null,
          },
          approvedByUserId: actorUserId,
        });
        setBusyId(null);
        if (res.error) {
          setError(res.error.message || 'Could not complete merge.');
          return;
        }
        setAttempt((n) => n + 1);
        ctx.onDataMutated?.(['duplicate-queue', 'directory']);
        return;
      }
      if (ev.actionId === 'undo-last-merge' && latestReversible) {
        setBusyId(latestReversible.id);
        setError(null);
        const res = await reverseDuplicateMerge({
          nonprofitId,
          auditId: latestReversible.id,
          reversedByUserId: actorUserId,
        });
        setBusyId(null);
        if (res.error) {
          setError(res.error.message || 'Could not restore merged record.');
          return;
        }
        setAttempt((n) => n + 1);
        ctx.onDataMutated?.(['duplicate-queue', 'directory']);
      }
    },
    [actorUserId, candidates, ctx, latestReversible, nonprofitId],
  );

  const headerActions: ExpandedAction[] = [];
  if (ctx.visibility === 'full' && latestReversible && !ctx.readOnlyActor) {
    headerActions.push({
      id: 'undo-last-merge',
      label: 'Undo last merge',
      tone: 'outline',
      disabled: busyId === latestReversible.id,
      confirm: {
        prompt: 'Restore the most recently merged donor record from audit history?',
        confirmLabel: 'Restore record',
      },
    });
  }

  const rows =
    ctx.visibility === 'summary'
      ? []
      : candidates.slice(0, MAX_DUP_ROWS).map((c) => ({
          id: c.id,
          primary: clampStencilText(
            `${c.survivor.displayName} / ${c.duplicate.displayName}`,
            'rowTitle',
          ),
          secondary: clampStencilText(c.matchReasons.join(', '), 'rowTitle'),
          chip: `${Math.round(c.confidenceScore * 100)}% match`,
          amount: `${(c.survivor.giftCount ?? 0) + (c.duplicate.giftCount ?? 0)} gifts`,
          actions: [
            {
              id: 'approve-merge',
              label: busyId === c.id ? 'Merging...' : 'Approve merge',
              tone: 'primary' as const,
              disabled: busyId === c.id,
              confirm: {
                prompt: `Merge "${c.duplicate.displayName}" into "${c.survivor.displayName}"? Reversible in one click.`,
                confirmLabel: 'Approve merge',
              },
            },
          ],
        }));

  return {
    headline: `${candidates.length.toLocaleString('en-US')} to review`,
    statusPill: auditHistory.length > 0 ? `${auditHistory.length} audited` : 'Reversible merges',
    headerActions,
    handlers: { onAction },
    loading: loading && people.loading,
    error: error ?? people.error ?? undefined,
    kpis: [
      { label: 'Candidates', value: candidates.length.toLocaleString('en-US') },
      { label: 'Audit log', value: auditHistory.length.toLocaleString('en-US') },
    ],
    rows,
    zeroLine:
      ctx.visibility === 'summary'
        ? `${candidates.length} potential duplicate pairs found. Donor names are hidden in summary view.`
        : 'No potential duplicate donor records found.',
  };
}
