import { useCallback, useEffect, useRef, useState } from 'react';

import { bootstrapMissionLedger, missionLedger } from '@api';
import type { MissionLedgerSnapshot } from '../fixtures/missionLedgerFixture';
import {
  hasBootstrapRun,
  isEmptyLedger,
  toReviewSnapshot,
  type LedgerRowSet,
} from '../reviewFlow/toReviewSnapshot';

/**
 * Load the live Mission Ledger for one org, composing a starter from public
 * data when there is nothing there yet.
 *
 * The self-heal is the point. The onboarding chain fires the bootstrap
 * fire-and-forget so signup is never blocked on a website crawl, which means
 * the run can be lost (tab closed, network dropped, edge cold-start). This hook
 * makes the review route the backstop: land on it with an empty Ledger and it
 * composes one, so the starter is never permanently missing just because the
 * fast path failed.
 *
 * `@api` resolves with `{ data, error }` and never rejects, so every call here
 * checks `error` explicitly. An awaited call that "succeeded" proves nothing.
 */

export type MissionLedgerReviewPhase = 'loading' | 'bootstrapping' | 'ready' | 'error';

export interface UseMissionLedgerReview {
  phase: MissionLedgerReviewPhase;
  snapshot: MissionLedgerSnapshot | null;
  errorMessage: string | null;
  /** Re-read the live tables (after an accept, or a manual retry). */
  refresh: () => Promise<void>;
  /** Compose a starter now, even when rows already exist. */
  runBootstrap: () => Promise<void>;
}

async function loadRows(nonprofitId: string): Promise<{ rows: LedgerRowSet; error: Error | null }> {
  const [missionRes, pillarsRes, aspirationsRes, voiceRes] = await Promise.all([
    missionLedger.getMission(nonprofitId),
    missionLedger.listPillars(nonprofitId),
    missionLedger.listAspirations(nonprofitId),
    missionLedger.getVoiceProfile(nonprofitId),
  ]);

  // The voice profile is admin-only at the RLS layer
  // (`voice_profile_select_admin`, verified live 2026-08-26). A non-admin read
  // comes back empty rather than failing, so its absence is never an error
  // here — the section renders its redaction note instead.
  const error = missionRes.error || pillarsRes.error || aspirationsRes.error || null;

  return {
    rows: {
      nonprofitId,
      mission: missionRes.data ?? null,
      pillars: pillarsRes.data ?? [],
      aspirations: aspirationsRes.data ?? [],
      voiceProfile: voiceRes.data ?? null,
    },
    error,
  };
}

export function useMissionLedgerReview(nonprofitId: string | undefined): UseMissionLedgerReview {
  const [phase, setPhase] = useState<MissionLedgerReviewPhase>('loading');
  const [snapshot, setSnapshot] = useState<MissionLedgerSnapshot | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // One self-heal attempt per mount. Without this a bootstrap that legitimately
  // composes nothing (no website, no BMF row) would re-run on every refresh.
  const bootstrapAttempted = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const refresh = useCallback(async () => {
    if (!nonprofitId) return;
    const { rows, error } = await loadRows(nonprofitId);
    if (!alive.current) return;
    if (error) {
      setErrorMessage(error.message);
      setPhase('error');
      return;
    }
    setSnapshot(toReviewSnapshot(rows));
    setErrorMessage(null);
    setPhase('ready');
  }, [nonprofitId]);

  const runBootstrap = useCallback(async () => {
    if (!nonprofitId) return;
    setPhase('bootstrapping');
    const { error } = await bootstrapMissionLedger(nonprofitId);
    if (!alive.current) return;
    if (error) {
      // A failed compose is not a dead end: whatever rows exist still render.
      // Surface the reason and fall through to a re-read.
      setErrorMessage(error.message);
    }
    await refresh();
  }, [nonprofitId, refresh]);

  useEffect(() => {
    let cancelled = false;

    if (!nonprofitId) {
      setPhase('error');
      setErrorMessage('No organization in the URL.');
      // Same cleanup on every path. An effect that hands back a disposer on
      // one branch and nothing on another is the asymmetry consistent-return
      // flags, and it is the shape that quietly drops the disposer the moment
      // someone adds a subscription above this guard.
      return () => {
        cancelled = true;
      };
    }

    void (async () => {
      setPhase('loading');
      const { rows, error } = await loadRows(nonprofitId);
      if (cancelled || !alive.current) return;

      if (error) {
        setErrorMessage(error.message);
        setPhase('error');
        return;
      }

      // Compose only for an org the bootstrapper has never touched. An org it
      // already ran against keeps whatever it found, however thin, instead of
      // re-crawling the same site on every visit.
      if (isEmptyLedger(rows) && !hasBootstrapRun(rows) && !bootstrapAttempted.current) {
        bootstrapAttempted.current = true;
        setSnapshot(toReviewSnapshot(rows));
        setPhase('bootstrapping');
        const { error: bootstrapError } = await bootstrapMissionLedger(nonprofitId);
        if (cancelled || !alive.current) return;
        if (bootstrapError) setErrorMessage(bootstrapError.message);

        const reread = await loadRows(nonprofitId);
        if (cancelled || !alive.current) return;
        setSnapshot(toReviewSnapshot(reread.rows));
        setPhase('ready');
        return;
      }

      setSnapshot(toReviewSnapshot(rows));
      setPhase('ready');
    })();

    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  return { phase, snapshot, errorMessage, refresh, runBootstrap };
}
