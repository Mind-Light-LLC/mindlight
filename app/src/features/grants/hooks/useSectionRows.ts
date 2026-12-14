import { useCallback, useEffect, useState } from 'react';
import { grantDataTablesApi } from '@api';
import type { ColumnSchema, RowData } from '../components/BrandedGrid/brandedGridTypes';

export interface UseSectionRows {
  rows: RowData[];
  loading: boolean;
  /** A failed WRITE. Reads that fail leave rows empty and set this too. */
  error: string | null;
  saving: boolean;
  /** Replace the whole row set. Optimistic: local state moves first. */
  setRows: (next: RowData[]) => Promise<void>;
}

/**
 * Read and write one section's structured rows.
 *
 * Shared by the financial and personnel editors, both of which are fixed-column
 * surfaces over the same per-section store the free-form data_table editor uses.
 * One storage contract for structured sections, three surfaces on top of it.
 *
 * OPTIMISTIC ON PURPOSE. A budget line's amount is typed a character at a time,
 * and waiting for a round trip before the total moves makes the editor feel
 * broken. Local state leads; a failed write surfaces as an error banner WITHOUT
 * reverting, because silently discarding what somebody just typed is worse than
 * showing them it did not save and letting them retry.
 */
export function useSectionRows(params: {
  sectionId: string;
  applicationId: string;
  nonprofitId: string;
  columns: ColumnSchema[];
  title?: string;
}): UseSectionRows {
  const { sectionId, applicationId, nonprofitId, columns, title } = params;
  const [rows, setLocal] = useState<RowData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      const { data, error: readError } = await grantDataTablesApi.get(sectionId);
      if (cancelled) return;
      if (readError) {
        setError(readError.message ?? 'Could not load this section.');
      } else if (data?.rows) {
        setLocal(Array.isArray(data.rows) ? (data.rows as RowData[]) : []);
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [sectionId]);

  const setRows = useCallback(
    async (next: RowData[]) => {
      setLocal(next);
      setSaving(true);
      const { error: writeError } = await grantDataTablesApi.upsert({
        section_id: sectionId,
        application_id: applicationId,
        nonprofit_id: nonprofitId,
        columns,
        rows: next,
        title: title ?? null,
      });
      setSaving(false);
      // Deliberately NOT reverting. See the note above.
      setError(writeError ? (writeError.message ?? 'That change did not save.') : null);
    },
    [sectionId, applicationId, nonprofitId, columns, title],
  );

  return { rows, loading, error, saving, setRows };
}
