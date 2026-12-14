import { useCallback, useEffect, useState } from 'react';
import { groupLibraryItems, listLibraryItems, type GroupedLibrary } from '@api';

export function useFilesLibrary(nonprofitId: string, open: boolean) {
  const [grouped, setGrouped] = useState<GroupedLibrary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!nonprofitId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await listLibraryItems(nonprofitId);
      if (res.error) setError(res.error.message);
      setGrouped(groupLibraryItems(res.data));
    } catch {
      setGrouped({ disciplines: [], unfiled: [] });
      setError('Could not load files.');
    } finally {
      setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    if (!open || !nonprofitId) return;
    void refresh();
  }, [open, nonprofitId, refresh]);

  return { grouped, loading, error, refresh };
}
