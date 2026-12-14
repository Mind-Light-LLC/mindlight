/**
 * Data spine for the Commitments surface: the org's open pledges with their
 * schedules, plus the three writes that change them.
 *
 * Every `@api` call resolves rather than throws, so a bare `await` would report
 * a rejected write as a success. Each mutation here destructures `error` and
 * surfaces it; nothing returns true on a write it did not confirm.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelDonorPledge,
  createDonorPledge,
  listDonorPledges,
  recordPledgePayment,
  type CreateDonorPledgeInput,
  type PledgeWithInstallments,
  type RecordPledgePaymentInput,
} from '@api';

export interface UsePledgesResult {
  pledges: PledgeWithInstallments[];
  loading: boolean;
  /** Last write failure, in the words the API gave us. Empty when clean. */
  error: string;
  saving: boolean;
  createPledge: (input: CreateDonorPledgeInput) => Promise<boolean>;
  recordPayment: (input: RecordPledgePaymentInput) => Promise<boolean>;
  cancelPledge: (pledgeId: string) => Promise<boolean>;
}

/**
 * Lives in src/hooks since 2026-09-02 (D1.8c): Campaigns imported it through the
 * Donors barrel, which put the whole Donors chunk on the Home and Programs cold
 * path for one hook that only talks to the api barrel.
 */
export function usePledges(nonprofitId?: string): UsePledgesResult {
  const [pledges, setPledges] = useState<PledgeWithInstallments[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const live = useRef(true);
  /**
   * Only the FIRST read of an org shows the loading state. Every write
   * refreshes through the same `load`, and raising `loading` there would swap
   * the whole list for "Loading pledges…" on each save, tearing down the row
   * the user is working in: an expanded schedule collapses and a half-typed
   * payment form disappears the moment the previous payment saves.
   */
  const settledOrg = useRef('');

  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!nonprofitId) {
      setPledges([]);
      settledOrg.current = '';
      setLoading(false);
      return;
    }
    if (settledOrg.current !== nonprofitId) setLoading(true);
    const { data, error: listError } = await listDonorPledges(nonprofitId);
    if (!live.current) return;
    setPledges(data);
    setError(listError ? listError.message : '');
    settledOrg.current = nonprofitId;
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  /** Run one write, surface its error, and refresh on success. */
  const mutate = useCallback(
    async (run: () => Promise<{ error: { message: string } | null }>): Promise<boolean> => {
      setSaving(true);
      setError('');
      const { error: writeError } = await run();
      if (writeError) {
        if (live.current) {
          setError(writeError.message);
          setSaving(false);
        }
        return false;
      }
      await load();
      if (live.current) setSaving(false);
      return true;
    },
    [load],
  );

  const createPledge = useCallback(
    (input: CreateDonorPledgeInput) => mutate(() => createDonorPledge(input)),
    [mutate],
  );

  const recordPayment = useCallback(
    (input: RecordPledgePaymentInput) => mutate(() => recordPledgePayment(input)),
    [mutate],
  );

  const cancelPledge = useCallback(
    (pledgeId: string) => mutate(() => cancelDonorPledge(pledgeId)),
    [mutate],
  );

  return { pledges, loading, error, saving, createPledge, recordPayment, cancelPledge };
}
