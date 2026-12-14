import { useCallback, useEffect, useState } from 'react';

import {
  createNote,
  listNotesForModule,
  retireNote,
  type ProgramSurfaceNote,
} from '@api/domains/programSurfaceNotes';

export type UseProgramSurfaceNotesResult = {
  notes: ProgramSurfaceNote[];
  loading: boolean;
  error: string | null;
  addNote: (recordId: string | null, body: string) => Promise<boolean>;
  removeNote: (id: string) => Promise<void>;
};

/**
 * The notes the signed-in person may see for one module, and the two writes.
 * The database decides visibility; this hook keeps a local copy in step. A
 * read failure is an `error` with an empty list, never a throw. Imported from
 * the domain directly because the `@api` barrel is claimed by another live
 * cell today; the follow-up that lands the barrel line retargets this import.
 */
export function useProgramSurfaceNotes(args: {
  nonprofitId: string;
  programId: string;
  moduleId: string;
}): UseProgramSurfaceNotesResult {
  const { nonprofitId, programId, moduleId } = args;
  const [notes, setNotes] = useState<ProgramSurfaceNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    if (!programId || !moduleId) {
      setNotes([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const res = await listNotesForModule(programId, moduleId);
    if (res.error) setError(res.error.message);
    else {
      setNotes(res.data);
      setError(null);
    }
    setLoading(false);
  }, [programId, moduleId]);

  useEffect(() => {
    void refetch();
  }, [refetch]);

  const addNote = useCallback(
    async (recordId: string | null, body: string) => {
      const res = await createNote({
        nonprofit_id: nonprofitId,
        program_id: programId,
        module_id: moduleId,
        record_id: recordId,
        body,
      });
      if (res.error || !res.data) {
        setError(res.error?.message ?? 'The note was not saved.');
        return false;
      }
      const created = res.data;
      setNotes((prev) => [created, ...prev]);
      setError(null);
      return true;
    },
    [nonprofitId, programId, moduleId],
  );

  const removeNote = useCallback(async (id: string) => {
    const res = await retireNote(id);
    if (res.error) {
      setError(res.error.message);
      return;
    }
    setNotes((prev) => prev.filter((n) => n.id !== id));
  }, []);

  return { notes, loading, error, addNote, removeNote };
}
