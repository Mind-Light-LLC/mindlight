/**
 * One NOFO run, owned in one place, whichever door started it.
 *
 * When intake produces a staged work item (`stagedWorkItemId`), zero grant or
 * application rows exist until the human clicks accept (`commitStaged`).
 * Discard rejects the staged work item (or deletes a legacy application row).
 */
import { useCallback, useRef, useState } from 'react';

import { grantsApi } from '@api';
import { useGrantNofoIntake, type NofoIntakeCompletePayload } from './useGrantNofoIntake';
import type { IntakeStatus } from '../../types/intake';

/** One NOFO run, from taken file to decidable verdict. */
export interface NofoIntakeRun {
  fileName: string;
  status: IntakeStatus;
  errorMessage: string | null;
}

export interface UseNofoIntakeRunOptions {
  nonprofitId: string | null;
  /** Refreshes the board once the fork resolves. */
  onChanged: () => void;
  /** Opens the grant the run created, on accept. */
  onOpenApplication: (applicationId: string) => void;
  /** Told when a run starts, so the board can show the pending card in place. */
  onStarted?: () => void;
}

export function useNofoIntakeRun({
  nonprofitId,
  onChanged,
  onOpenApplication,
  onStarted,
}: UseNofoIntakeRunOptions) {
  const [run, setRun] = useState<NofoIntakeRun | null>(null);
  const [settled, setSettled] = useState<NofoIntakeCompletePayload | null>(null);
  const [commitError, setCommitError] = useState<string | null>(null);
  const [isCommitting, setIsCommitting] = useState(false);
  const lastFileRef = useRef<File | null>(null);
  const committingRef = useRef(false);

  const handleComplete = useCallback((payload: NofoIntakeCompletePayload) => {
    setSettled(payload);
  }, []);

  const intake = useGrantNofoIntake({
    nonprofitId: nonprofitId ?? '',
    onComplete: handleComplete,
  });

  const { status, error, processFile, isBusy, commitStaged, discardStaged } = intake;

  const startIntake = useCallback(
    (file: File | null | undefined) => {
      if (!file || !nonprofitId || isBusy || committingRef.current) return;
      lastFileRef.current = file;
      setSettled(null);
      setCommitError(null);
      setRun({ fileName: file.name, status: 'uploading', errorMessage: null });
      onStarted?.();
      void processFile(file);
    },
    [nonprofitId, isBusy, processFile, onStarted],
  );

  const retry = useCallback(() => {
    if (committingRef.current) return;
    startIntake(lastFileRef.current);
  }, [startIntake]);

  const liveRun: NofoIntakeRun | null = run
    ? {
        ...run,
        status,
        errorMessage: status === 'error' ? (error?.message ?? 'Upload failed.') : commitError,
      }
    : null;

  const discard = useCallback(async () => {
    if (committingRef.current) return;
    const applicationId = settled?.applicationId;
    const stagedWorkItemId = settled?.stagedWorkItemId;
    setRun(null);
    setSettled(null);
    setCommitError(null);

    if (stagedWorkItemId && !applicationId) {
      try {
        await discardStaged?.(stagedWorkItemId);
      } finally {
        onChanged();
      }
      return;
    }

    if (!applicationId) return;
    try {
      await grantsApi.deleteApplication(applicationId);
    } finally {
      onChanged();
    }
  }, [settled, discardStaged, onChanged]);

  const accept = useCallback(async () => {
    if (committingRef.current) return;
    const applicationId = settled?.applicationId;
    const stagedWorkItemId = settled?.stagedWorkItemId;

    if (stagedWorkItemId && !applicationId) {
      if (!commitStaged) return;
      committingRef.current = true;
      setIsCommitting(true);
      setCommitError(null);
      try {
        const committed = await commitStaged(stagedWorkItemId);
        setRun(null);
        setSettled(null);
        onChanged();
        if (committed.applicationId) onOpenApplication(committed.applicationId);
      } catch (err) {
        setCommitError(err instanceof Error ? err.message : 'Could not approve staged NOFO.');
      } finally {
        committingRef.current = false;
        setIsCommitting(false);
      }
      return;
    }

    setRun(null);
    setSettled(null);
    setCommitError(null);
    onChanged();
    if (applicationId) onOpenApplication(applicationId);
  }, [settled, commitStaged, onChanged, onOpenApplication]);

  return {
    run: liveRun,
    settled,
    startIntake,
    retry,
    discard,
    accept,
    isBusy,
    isCommitting,
    document: intake.document,
    clearDocument: intake.clearDocument,
    status,
    error,
  };
}
