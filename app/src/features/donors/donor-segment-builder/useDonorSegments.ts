import { useCallback, useEffect, useState } from 'react';
import { createDonorSegment, deleteDonorSegment, listDonorSegments, type DonorSegment } from '@api';
import type { SavedSegment } from './types';

/**
 * Owns the org's persisted donor segments for the segment builder.
 *
 * Persistence is org-scoped through the `@api` donorSegments domain (RLS by
 * nonprofit_team membership). The hook is deliberately soft-failing so the
 * builder never breaks on a transient error or a signed-out / org-less context:
 *   - Load failures leave the list empty (no throw, no toast).
 *   - Saves are optimistic; on a successful insert the temp row is swapped for
 *     the persisted row (real id), on failure the local row simply won't survive
 *     a refresh — matching the pre-persistence in-memory behavior.
 *   - Without a nonprofit id the hook stays fully local (no network), so the
 *     builder still works in isolation.
 *
 * The persisted `definition` payload is `{ filters, count }`: `filters` is the
 * criteria to re-apply, `count` is the save-time donor count (a real snapshot).
 */

interface StoredDefinition {
  filters?: Record<string, unknown>;
  count?: number;
}

function toSavedSegment(row: DonorSegment): SavedSegment {
  const def = (row.definition ?? {}) as StoredDefinition;
  return {
    id: row.id,
    name: row.name,
    filters: def.filters ?? {},
    count: typeof def.count === 'number' ? def.count : 0,
    savedAt: row.created_at,
  };
}

export interface UseDonorSegments {
  savedSegments: SavedSegment[];
  saveSegment: (name: string, filters: Record<string, unknown>, count: number) => void;
  deleteSegment: (id: string) => void;
}

export function useDonorSegments(nonprofitId?: string): UseDonorSegments {
  const [savedSegments, setSavedSegments] = useState<SavedSegment[]>([]);

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let active = true;
    void listDonorSegments(nonprofitId)
      .then((res) => {
        if (active && !res.error) setSavedSegments(res.data.map(toSavedSegment));
      })
      .catch(() => {
        /* soft-fail: keep whatever is already in state */
      });
    return () => {
      active = false;
    };
  }, [nonprofitId]);

  const saveSegment = useCallback(
    (name: string, filters: Record<string, unknown>, count: number) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      const tempId = `tmp-${Date.now()}`;
      const optimistic: SavedSegment = {
        id: tempId,
        name: trimmed,
        filters,
        count,
        savedAt: new Date().toISOString(),
      };
      setSavedSegments((prev) => [optimistic, ...prev]);
      if (!nonprofitId) return; // local-only when no org context
      void createDonorSegment({
        nonprofit_id: nonprofitId,
        name: trimmed,
        definition: { filters, count },
      })
        .then((res) => {
          if (res.data) {
            const saved = toSavedSegment(res.data);
            setSavedSegments((prev) => prev.map((s) => (s.id === tempId ? saved : s)));
          }
        })
        .catch(() => {
          /* soft-fail: keep the optimistic (local-only) row */
        });
    },
    [nonprofitId],
  );

  const deleteSegment = useCallback(
    (id: string) => {
      setSavedSegments((prev) => prev.filter((s) => s.id !== id));
      if (!nonprofitId || id.startsWith('tmp-')) return; // nothing persisted to remove
      void deleteDonorSegment(id).catch(() => {
        /* soft-fail: already removed locally */
      });
    },
    [nonprofitId],
  );

  return { savedSegments, saveSegment, deleteSegment };
}
