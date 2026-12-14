import { useCallback, useEffect, useState } from 'react';
import { getWorkspaceFileEvidence, type FileEvidence } from '@api/fileEvidence';

interface EvidenceState {
  key: string;
  evidence: FileEvidence | null;
  error: string | null;
  loading: boolean;
}

export function useFileEvidence(nonprofitId: string, fileId: string | null) {
  const key = `${nonprofitId}:${fileId ?? ''}`;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<EvidenceState>({
    key: '',
    evidence: null,
    error: null,
    loading: false,
  });
  const refresh = useCallback(() => setAttempt((value) => value + 1), []);
  useEffect(() => {
    if (!fileId || !nonprofitId) return undefined;
    let active = true;
    setState({ key, evidence: null, error: null, loading: true });
    void getWorkspaceFileEvidence(nonprofitId, fileId).then((result) => {
      if (active)
        setState({
          key,
          evidence: result.data,
          error: result.error?.message ?? null,
          loading: false,
        });
    });
    return () => {
      active = false;
    };
  }, [nonprofitId, fileId, key, attempt]);
  const current =
    state.key === key
      ? state
      : { evidence: null, error: null, loading: Boolean(fileId && nonprofitId) };
  return { ...current, refresh };
}
