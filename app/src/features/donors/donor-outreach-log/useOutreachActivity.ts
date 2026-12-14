import { useEffect, useState } from 'react';
import { orgActivityApi } from '@api';
import { deriveActivityItems, type OutreachActivityItem } from './outreachModel';

/**
 * Reads the Knowledge Hub governance/audit feed
 * (`orgActivityApi.listOrgActivity`) and reduces it to recorded comms actions.
 * This is a read of the same audit feed the rest of the workspace uses — no new
 * backend, no engagement instrumentation (none exists). Fails soft (empty).
 */
export interface UseOutreachActivityResult {
  items: OutreachActivityItem[];
  loading: boolean;
  error: string | null;
}

export function useOutreachActivity(nonprofitId: string | undefined): UseOutreachActivityResult {
  const [items, setItems] = useState<OutreachActivityItem[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(nonprofitId));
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
    orgActivityApi
      .listOrgActivity({ nonprofitId, limit: 50 })
      .then((res) => {
        if (!alive) return;
        if (res.error || !res.data) {
          setItems([]);
          setError('Recent outreach could not be loaded.');
        } else {
          setItems(deriveActivityItems(res.data.rows));
        }
      })
      .catch(() => {
        if (alive) {
          setItems([]);
          setError('Recent outreach could not be loaded.');
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [nonprofitId]);

  return { items, loading, error };
}
