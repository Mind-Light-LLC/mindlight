import { useCallback, useEffect, useState } from 'react';
import { assistantActions, intelligenceApi } from '@api';
import { deriveApprovalItems, type OutreachApprovalItem } from './outreachModel';

/**
 * Reads the SAME governed source the Home "Needs your approval" inbox reads —
 * `intelligenceApi.listWorkItems(nonprofitId, { status: 'pending_approval' })` —
 * and narrows it to comms sends (`communications.send`). Approve/reject run the
 * exact governed path (`assistantActions.executeWorkItem` / `rejectWorkItem`)
 * that `TasksSurface` uses; this surface does not add a second
 * approval mechanism or a new query. Reads fail soft (empty on error).
 */
export interface UseOutreachApprovalsResult {
  items: OutreachApprovalItem[];
  loading: boolean;
  busyId: string | null;
  notice: string | null;
  error: string | null;
  approve: (item: OutreachApprovalItem) => Promise<void>;
  reject: (item: OutreachApprovalItem) => Promise<void>;
}

export function useOutreachApprovals(
  nonprofitId: string | undefined,
  userId: string | null,
): UseOutreachApprovalsResult {
  const [items, setItems] = useState<OutreachApprovalItem[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(nonprofitId));
  const [busyId, setBusyId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!nonprofitId) {
      setItems([]);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let alive = true;
    setLoading(true);
    setError(null);
    intelligenceApi
      .listWorkItems(nonprofitId, { status: 'pending_approval', limit: 50 })
      .then((res) => {
        if (!alive) return;
        if (res.error || !Array.isArray(res.data)) {
          setItems([]);
          setError('Approval drafts could not be loaded.');
        } else {
          setItems(deriveApprovalItems(res.data));
        }
      })
      .catch(() => {
        if (alive) {
          setItems([]);
          setError('Approval drafts could not be loaded.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId]);

  const approve = useCallback(
    async (item: OutreachApprovalItem) => {
      if (busyId) return;
      setBusyId(item.id);
      setNotice(null);
      try {
        const result = await assistantActions.executeWorkItem(item.id, { userId });
        if (result.success) {
          setItems((prev) => prev.filter((i) => i.id !== item.id));
          setNotice(result.message || 'Sent.');
        } else {
          setNotice(result.message);
        }
      } catch {
        setNotice('That send could not run. Try again in a moment.');
      } finally {
        setBusyId(null);
      }
    },
    [busyId, userId],
  );

  const reject = useCallback(
    async (item: OutreachApprovalItem) => {
      if (busyId) return;
      setBusyId(item.id);
      setNotice(null);
      try {
        const result = await assistantActions.rejectWorkItem(item.id, {
          expectedEntityVersion: item.entityVersion,
        });
        const failed =
          result && typeof result === 'object' && 'error' in result && Boolean(result.error);
        if (failed) {
          setNotice('Could not dismiss that draft.');
          return;
        }
        setItems((prev) => prev.filter((i) => i.id !== item.id));
        setNotice('Draft dismissed. Nothing was sent.');
      } catch {
        setNotice('Could not dismiss that draft.');
      } finally {
        setBusyId(null);
      }
    },
    [busyId],
  );

  return { items, loading, busyId, notice, error, approve, reject };
}
