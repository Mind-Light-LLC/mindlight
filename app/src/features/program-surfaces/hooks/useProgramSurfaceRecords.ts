import { useCallback, useEffect, useState } from 'react';

import {
  createRecord,
  listRecordsForModule,
  removeRecord,
  updateRecord,
  type ProgramSurfaceRecord,
} from '@api';

export type UseProgramSurfaceRecordsParams = {
  programId: string;
  nonprofitId: string;
  moduleId: string;
  moduleType: string;
};

export type UseProgramSurfaceRecordsResult = {
  records: ProgramSurfaceRecord[];
  loading: boolean;
  error: string | null;
  addRecord: (data: Record<string, unknown>) => Promise<ProgramSurfaceRecord | null>;
  editRecord: (id: string, data: Record<string, unknown>) => Promise<void>;
  deleteRecord: (id: string) => Promise<void>;
  refetch: () => Promise<void>;
};

/**
 * Loads and mutates the persisted rows for one program-surface module
 * (`program_surface_records`), scoped to (programId, moduleId). Every write goes
 * through the `@api` domain under RLS as the signed-in user; the hook keeps a
 * local copy in sync so modules re-render without a refetch. Resilient by
 * design: a read failure surfaces as `error` with an empty list, never a throw,
 * so a module renders an honest empty state when signed out or offline.
 */
export function useProgramSurfaceRecords({
  programId,
  nonprofitId,
  moduleId,
  moduleType,
}: UseProgramSurfaceRecordsParams): UseProgramSurfaceRecordsResult {
  const [records, setRecords] = useState<ProgramSurfaceRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!programId || !moduleId) {
      setRecords([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await listRecordsForModule(programId, moduleId);
    if (res.error) {
      setError(res.error.message);
    } else {
      setRecords(res.data);
      setError(null);
    }
    setLoading(false);
  }, [programId, moduleId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const addRecord = useCallback(
    async (data: Record<string, unknown>) => {
      const res = await createRecord({
        nonprofit_id: nonprofitId,
        program_id: programId,
        module_id: moduleId,
        module_type: moduleType,
        data,
      });
      if (res.error) {
        setError(res.error.message);
        return null;
      }
      if (res.data) {
        const created = res.data;
        setRecords((prev) => [...prev, created]);
      }
      return res.data;
    },
    [nonprofitId, programId, moduleId, moduleType],
  );

  const editRecord = useCallback(async (id: string, data: Record<string, unknown>) => {
    const res = await updateRecord(id, { data });
    if (res.error) {
      setError(res.error.message);
      return;
    }
    if (res.data) {
      const updated = res.data;
      setRecords((prev) => prev.map((r) => (r.id === id ? updated : r)));
    }
  }, []);

  const deleteRecord = useCallback(async (id: string) => {
    const res = await removeRecord(id);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    setRecords((prev) => prev.filter((r) => r.id !== id));
  }, []);

  return { records, loading, error, addRecord, editRecord, deleteRecord, refetch };
}
