import { useCallback, useEffect, useState } from 'react';
import { programsApi } from '@api';
import type { ProgramArtifactRecord, ProgramArtifactType } from '../artifacts/programArtifactTypes';

export function useProgramArtifacts(nonprofitId: string | undefined, programId: string) {
  const [artifacts, setArtifacts] = useState<ProgramArtifactRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!nonprofitId || !programId) return;
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await programsApi.listArtifacts(nonprofitId, programId);
      if (err) throw err;
      setArtifacts((data?.artifacts as ProgramArtifactRecord[]) ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load artifacts');
    } finally {
      setLoading(false);
    }
  }, [nonprofitId, programId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  const createFromSpine = useCallback(
    async (artifactType: ProgramArtifactType, seeded: { title: string; content: unknown }) => {
      if (!nonprofitId) return null;
      const { data, error: err } = await programsApi.createArtifact(nonprofitId, programId, {
        artifact_type: artifactType,
        title: seeded.title,
        content: seeded.content,
      });
      if (err) throw err;
      await reload();
      return data?.artifact as ProgramArtifactRecord | undefined;
    },
    [nonprofitId, programId, reload],
  );

  const updateArtifact = useCallback(
    async (artifactId: string, patch: Record<string, unknown>) => {
      if (!nonprofitId) return;
      const { error: err } = await programsApi.updateArtifact(nonprofitId, artifactId, patch);
      if (err) throw err;
      await reload();
    },
    [nonprofitId, reload],
  );

  return { artifacts, loading, error, reload, createFromSpine, updateArtifact };
}
