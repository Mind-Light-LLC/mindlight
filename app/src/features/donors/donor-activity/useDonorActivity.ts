import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  completeDonorTask,
  createDonorFollowUp,
  createDonorInteraction,
  listDonorInteractions,
  listDonorTasks,
  type CreateDonorFollowUpInput,
  type CreateDonorInteractionInput,
  type DonorInteractionRow,
  type DonorTaskRow,
} from '@api';
import { donorFollowUps } from './followUpModel';

/**
 * Loads one donor's logged interactions and the org's donor-linked follow-ups,
 * and exposes the three writes the record offers.
 *
 * ONE TASK READ, TWO CONSUMERS. The follow-up read is org-wide because the same
 * rows feed the Today strip; the record narrows to this donor through the pure
 * model rather than issuing a second query.
 *
 * EVERY WRITE RETURNS ITS ERROR. The API layer never throws, so a caller that
 * ignores `error` gets a silent failure; these wrappers surface it and refuse to
 * report success on a rejected write.
 */
export interface DonorActivityState {
  interactions: DonorInteractionRow[];
  /** Open follow-ups for THIS donor, most urgent first. */
  followUps: DonorTaskRow[];
  /** Every donor-linked task in the org, for callers that need the org view. */
  allTasks: DonorTaskRow[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  logInteraction: (
    input: Omit<CreateDonorInteractionInput, 'nonprofit_id' | 'donor_key'>,
  ) => Promise<string | null>;
  addFollowUp: (
    input: Omit<CreateDonorFollowUpInput, 'nonprofit_id' | 'donor_key' | 'donor_label'>,
  ) => Promise<string | null>;
  completeFollowUp: (taskId: string) => Promise<string | null>;
}

export function useDonorActivity(
  nonprofitId: string | undefined,
  donorKey: string,
  donorLabel: string,
): DonorActivityState {
  const [interactions, setInteractions] = useState<DonorInteractionRow[]>([]);
  const [allTasks, setAllTasks] = useState<DonorTaskRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId || !donorKey) {
      setInteractions([]);
      setAllTasks([]);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }
    setLoading(true);
    Promise.all([listDonorInteractions(nonprofitId, donorKey), listDonorTasks(nonprofitId)]).then(
      ([logged, tasks]) => {
        if (cancelled) return;
        setInteractions(logged.data);
        setAllTasks(tasks.data);
        setError(logged.error?.message ?? tasks.error?.message ?? null);
        setLoading(false);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [nonprofitId, donorKey, nonce]);

  const followUps = useMemo(() => donorFollowUps(allTasks, donorKey), [allTasks, donorKey]);

  const logInteraction = useCallback<DonorActivityState['logInteraction']>(
    async (input) => {
      if (!nonprofitId || !donorKey) return 'This donor cannot be identified yet.';
      const { error: writeError } = await createDonorInteraction({
        ...input,
        nonprofit_id: nonprofitId,
        donor_key: donorKey,
      });
      if (writeError) return writeError.message;
      reload();
      return null;
    },
    [nonprofitId, donorKey, reload],
  );

  const addFollowUp = useCallback<DonorActivityState['addFollowUp']>(
    async (input) => {
      if (!nonprofitId || !donorKey) return 'This donor cannot be identified yet.';
      const { error: writeError } = await createDonorFollowUp({
        ...input,
        nonprofit_id: nonprofitId,
        donor_key: donorKey,
        donor_label: donorLabel,
      });
      if (writeError) return writeError.message;
      reload();
      return null;
    },
    [nonprofitId, donorKey, donorLabel, reload],
  );

  const completeFollowUp = useCallback<DonorActivityState['completeFollowUp']>(
    async (taskId) => {
      const { error: writeError } = await completeDonorTask(taskId);
      if (writeError) return writeError.message;
      reload();
      return null;
    },
    [reload],
  );

  return {
    interactions,
    followUps,
    allTasks,
    loading,
    error,
    reload,
    logInteraction,
    addFollowUp,
    completeFollowUp,
  };
}
