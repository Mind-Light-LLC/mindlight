import { useEffect, useRef } from 'react';
import { supabase } from '@lib/supabaseClient'; // eslint-disable-line no-restricted-imports -- polls phil_assistant_runs until realtime arrives; T507 moves the poll into src/api
import { closeRealtimeChannel, openRealtimeChannel } from '@lib/realtime';
import type { SetStateAction } from 'react';
import type { PhilThinkingState } from '../types';
import {
  buildPhilThinkingStepsFromAssistantRunRow,
  extractPhilRunLiveActivityLine,
  philAssistantRunProgressFingerprint,
} from '../utils/philAssistantRunProgressShape';

type SetThinking = (value: SetStateAction<PhilThinkingState>) => void;

/** Interval between fallback polls once polling has started. */
export const POLL_MS = 2600;
/**
 * Realtime is the primary channel. Polling starts only after this much silence
 * from it, so a healthy subscription costs zero extra reads.
 */
export const REALTIME_SILENCE_MS = 4000;
/**
 * Hard ceiling on fallback polls per in-flight turn, about a minute at
 * {@link POLL_MS}. A turn that is still "running" past that is either finished
 * (the row will say so on delivery) or stuck, and neither is helped by a
 * read every 2.6 seconds for as long as the tab stays open.
 */
export const MAX_FALLBACK_POLLS = 24;

/**
 * Subscribes to `phil_assistant_runs` for the active conversation and mirrors
 * Edge `metadata.currentPhase` / `metadata.phaseLog` into {@link PhilThinkingState}
 * while a tactical request is in flight.
 *
 * The fallback poll used to start at once and run unbounded for the whole
 * turn, alongside a working Realtime channel, so every in-flight turn cost a
 * read every 2.6 seconds whether or not Realtime was delivering. Now (#598
 * slice B) one read runs at mount, to catch a run already in progress, and the
 * interval starts only after {@link REALTIME_SILENCE_MS} without a Realtime
 * event, stops the moment one arrives, is capped at {@link MAX_FALLBACK_POLLS},
 * and is cleared with the channel on unmount or a conversation change. Rows are
 * deduped by fingerprint, so a poll and a Realtime event carrying the same
 * progress never apply twice.
 */
export function usePhilAssistantRunProgress(opts: {
  conversationId: string | null;
  enabled: boolean;
  setThinkingState: SetThinking;
}) {
  const { conversationId, enabled, setThinkingState } = opts;
  const lastFingerprintRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled || !conversationId || !supabase) return undefined;

    const applyRow = (row: Record<string, unknown> | null) => {
      if (!row) return;
      const fp = philAssistantRunProgressFingerprint(row);
      if (fp && fp === lastFingerprintRef.current) return;
      if (fp) lastFingerprintRef.current = fp;

      const steps = buildPhilThinkingStepsFromAssistantRunRow(row);
      if (!steps?.length) return;
      const liveActivityLine = extractPhilRunLiveActivityLine(row);

      setThinkingState((prev) => {
        if (!prev.isActive) return prev;
        return {
          ...prev,
          thinkingUi: 'cursor',
          currentStep: '',
          steps,
          liveActivityLine,
        };
      });
    };

    const filter = `conversation_id=eq.${conversationId}`;

    const pollLatestRunning = async () => {
      const { data, error } = await supabase
        .from('phil_assistant_runs')
        .select('run_status,metadata')
        .eq('conversation_id', conversationId)
        .eq('run_status', 'running')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) return;
      applyRow(data as Record<string, unknown>);
    };

    let polls = 0;
    let pollId: number | null = null;
    let silenceId: number | null = null;
    let sawRealtime = false;

    const stopPolling = () => {
      if (pollId !== null) {
        window.clearInterval(pollId);
        pollId = null;
      }
    };
    const startPolling = () => {
      if (pollId !== null || sawRealtime || polls >= MAX_FALLBACK_POLLS) return;
      pollId = window.setInterval(() => {
        if (polls >= MAX_FALLBACK_POLLS) {
          stopPolling();
          return;
        }
        polls += 1;
        void pollLatestRunning();
      }, POLL_MS);
    };

    // One read at mount catches a run that was already in progress (a reload
    // mid-turn); it counts against the cap like any other poll.
    polls += 1;
    void pollLatestRunning();
    silenceId = window.setTimeout(startPolling, REALTIME_SILENCE_MS);

    // One `*` binding rather than an INSERT binding plus an UPDATE binding.
    // Both handlers were `applyRow`, so the pair was two RLS checks per change
    // to reach the same call, and `*` covers DELETE too (which applyRow ignores,
    // because a deleted run has no progress to mirror).
    const ch = openRealtimeChannel(`phil-assistant-runs-${conversationId}`);
    ch?.on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'phil_assistant_runs', filter },
      (payload) => {
        sawRealtime = true;
        stopPolling();
        applyRow(payload.new as Record<string, unknown> | null);
      },
    ).subscribe();

    return () => {
      if (silenceId !== null) window.clearTimeout(silenceId);
      stopPolling();
      lastFingerprintRef.current = null;
      closeRealtimeChannel(ch);
    };
  }, [enabled, conversationId, setThinkingState]);
}
