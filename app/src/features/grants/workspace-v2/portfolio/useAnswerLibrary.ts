import { useEffect, useMemo, useRef, useState } from 'react';
import { grantsApi, grantKbApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import {
  grantAnswerEntries,
  buildProvenanceMap,
  matchesLibraryQuery,
  partitionLibrary,
  type AnswerLibraryEntry,
  type AnswerProvenance,
} from './answerLibraryModel';

type LoadState = 'no-org' | 'loading' | 'error' | 'empty' | 'ready';

export function useAnswerLibrary(nonprofitId: string) {
  const toast = useToast();
  const confirm = useConfirmDialog();
  const [entries, setEntries] = useState<AnswerLibraryEntry[]>([]);
  const [provenanceMap, setProvenanceMap] = useState(new Map<string, AnswerProvenance>());
  const [loadState, setLoadState] = useState<LoadState>(nonprofitId ? 'loading' : 'no-org');
  const [query, setQuery] = useState('');
  const [showHistory, setShowHistory] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const mounted = useRef(false);
  const mutationLock = useRef(false);
  const reload = () => setReloadKey((key) => key + 1);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (!nonprofitId) return undefined;
    let active = true;
    setLoadState('loading');
    grantsApi
      .listKnowledgeBase(nonprofitId)
      .then((result) => {
        if (!active) return;
        if (result.error) {
          setLoadState('error');
          return;
        }
        const parsed = grantAnswerEntries(result.data);
        setEntries(parsed);
        setProvenanceMap(buildProvenanceMap(result.data));
        setLoadState(parsed.length ? 'ready' : 'empty');
      })
      .catch(() => {
        if (active) setLoadState('error');
      });
    return () => {
      active = false;
    };
  }, [nonprofitId, reloadKey]);

  const { current, history } = useMemo(() => partitionLibrary(entries), [entries]);
  const filtered = useMemo(
    () =>
      (showHistory ? [...current, ...history] : current).filter((entry) =>
        matchesLibraryQuery(entry, query),
      ),
    [showHistory, current, history, query],
  );
  const selectedEntry = filtered.find((entry) => entry.id === selectedId) ?? null;
  useEffect(() => {
    if (selectedId && !selectedEntry) setSelectedId(null);
  }, [selectedId, selectedEntry]);

  const mutate = async (id: string, restore: boolean) => {
    if (!mounted.current || mutationLock.current || !entries.some((entry) => entry.id === id))
      return;
    mutationLock.current = true;
    setBusyId(id);
    try {
      if (restore) {
        const approved = await confirm({
          title: 'Is this answer still accurate?',
          message:
            'Restoring makes this answer available for Phil to reuse immediately. Confirm it reflects your current work.',
          confirmLabel: 'Restore for reuse',
          cancelLabel: 'Keep retired',
          variant: 'warning',
        });
        if (!approved || !mounted.current) return;
      }
      const result = restore
        ? await grantKbApi.restoreCurrent(id)
        : await grantKbApi.markNotCurrent(id, 'abandoned');
      if (!mounted.current) return;
      if (result.error) throw new Error('Answer update failed');
      setEntries((previous) =>
        previous.map((entry) =>
          entry.id === id
            ? {
                ...entry,
                supersededAt: restore ? null : new Date().toISOString(),
                supersedeKind: restore ? null : 'abandoned',
              }
            : entry,
        ),
      );
      toast.success(
        restore ? 'Answer restored for reuse.' : 'Answer retired. Phil will no longer reuse it.',
      );
      reload();
    } catch {
      if (mounted.current)
        toast.error(
          restore
            ? 'Could not restore the answer. Try again.'
            : 'Could not retire the answer. Try again.',
        );
    } finally {
      mutationLock.current = false;
      if (mounted.current) setBusyId(null);
    }
  };

  return {
    loadState,
    current,
    history,
    filtered,
    provenanceMap,
    query,
    setQuery,
    showHistory,
    setShowHistory,
    selectedId,
    setSelectedId,
    selectedEntry,
    busyId,
    reload,
    onAbandon: (id: string) => {
      void mutate(id, false);
    },
    onRestore: (id: string) => {
      void mutate(id, true);
    },
  };
}
