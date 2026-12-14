import { supabase } from '@lib/supabaseClient'; // eslint-disable-line no-restricted-imports -- reads phil_jobs and its stream events and invokes phil-job-runner; T507 moves these into src/api
import { closeRealtimeChannel, openRealtimeChannel } from '@lib/realtime';
import type { RealtimeChannel } from '@supabase/supabase-js';
import type { PhilJobResultV1, PhilJobStatus } from '../runtime/philJobs';

export type PhilJobTerminalRow = {
  id: string;
  status: PhilJobStatus;
  result: PhilJobResultV1 | Record<string, unknown> | null;
};

/** Normalized row from `phil_job_stream_events` (replay + realtime INSERT). */
export type PhilJobStreamDbRow = {
  id: number;
  job_id: string;
  event_type: string;
  payload: Record<string, unknown>;
};

export type SubscribePhilJobOptions = {
  onStreamEvent?: (row: PhilJobStreamDbRow) => void;
};

const POLL_MS = 2_000;

function normalizePhilJobStreamRow(raw: Record<string, unknown>): PhilJobStreamDbRow {
  return {
    id: Number(raw.id),
    job_id: String(raw.job_id ?? ''),
    event_type: String(raw.event_type ?? ''),
    payload:
      raw.payload && typeof raw.payload === 'object' && !Array.isArray(raw.payload)
        ? (raw.payload as Record<string, unknown>)
        : {},
  };
}

/**
 * Subscribes to the job row, invokes `phil-job-runner` after Realtime is ready, then resolves when the row is terminal.
 * If Realtime returns CHANNEL_ERROR (table not in publication, project config, network), falls back to invoke + polling.
 * Always removes the Realtime channel when the promise settles or when `signal` aborts.
 *
 * When `options.onStreamEvent` is set, replays `phil_job_stream_events` and subscribes to INSERTs for this `jobId`.
 */
export function subscribeInvokeAndWaitForPhilJob(
  jobId: string,
  signal?: AbortSignal,
  options?: SubscribePhilJobOptions,
): Promise<PhilJobTerminalRow> {
  return new Promise((resolve, reject) => {
    let settled = false;
    // Guards the SUBSCRIBED branch below. Supabase re-fires the subscribe
    // callback on every reconnect, so without this a dropped socket re-ran the
    // whole start sequence: a second stream channel was opened and the first
    // orphaned (a leak the census would count), and `phil-job-runner` was
    // invoked again for a job already running.
    let started = false;
    let channel: RealtimeChannel | null = null;
    let streamChannel: RealtimeChannel | null = null;
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let pollId: ReturnType<typeof setInterval> | undefined;

    const tearDown = () => {
      if (timeoutId) clearTimeout(timeoutId);
      if (pollId) clearInterval(pollId);
      signal?.removeEventListener('abort', onAbort);
      if (channel) {
        closeRealtimeChannel(channel);
        channel = null;
      }
      if (streamChannel) {
        closeRealtimeChannel(streamChannel);
        streamChannel = null;
      }
    };

    const finishOk = (row: PhilJobTerminalRow) => {
      if (settled) return;
      settled = true;
      tearDown();
      resolve(row);
    };

    const finishErr = (err: Error) => {
      if (settled) return;
      settled = true;
      tearDown();
      reject(err);
    };

    const onAbort = () => finishErr(new Error('Aborted'));

    const maybeTerminal = (raw: { status?: string; result?: unknown; id?: string } | null) => {
      if (!raw || (raw.status !== 'completed' && raw.status !== 'failed')) return;
      finishOk({
        id: raw.id || jobId,
        status: raw.status as PhilJobStatus,
        result: (raw.result as PhilJobTerminalRow['result']) ?? null,
      });
    };

    const fetchSnapshot = async () => {
      const { data: snap, error: snapErr } = await supabase
        .from('phil_jobs')
        .select('id,status,result')
        .eq('id', jobId)
        .maybeSingle();

      if (snapErr) {
        const msg =
          typeof snapErr === 'object' &&
          'message' in snapErr &&
          typeof (snapErr as { message?: unknown }).message === 'string'
            ? (snapErr as { message: string }).message
            : 'Failed to load Phil job.';
        finishErr(snapErr instanceof Error ? snapErr : new Error(msg));
        return null;
      }
      return snap as { status?: string; result?: unknown; id?: string } | null;
    };

    const invokeRunner = async () => {
      const { data: invokeData, error: invokeErr } = await supabase.functions.invoke(
        'phil-job-runner',
        {
          body: { action: 'run', jobId },
        },
      );
      if (!invokeErr) return;

      const { data: afterInvoke } = await supabase
        .from('phil_jobs')
        .select('id,status,result')
        .eq('id', jobId)
        .maybeSingle();
      if (afterInvoke?.status === 'failed' || afterInvoke?.status === 'completed') {
        maybeTerminal(afterInvoke as { status?: string; result?: unknown; id?: string });
        return;
      }
      const bodyErr =
        invokeData &&
        typeof invokeData === 'object' &&
        'error' in invokeData &&
        typeof (invokeData as { error?: unknown }).error === 'string'
          ? (invokeData as { error: string }).error
          : null;
      const msg = [invokeErr.message || 'Could not start Phil job runner.', bodyErr]
        .filter(Boolean)
        .join(' — ');
      if (import.meta.env.DEV) {
        console.warn('[Phil job] phil-job-runner HTTP error', {
          jobId,
          invokeErr,
          invokeData,
        });
      }
      finishErr(new Error(msg));
    };

    const snapshotInvokeMaybeTerminal = async () => {
      const snap = await fetchSnapshot();
      if (settled) return;
      if (snap === null) return;
      maybeTerminal(snap);
      if (settled) return;
      await invokeRunner();
    };

    const startPolling = () => {
      if (pollId !== undefined || settled) return;
      pollId = setInterval(() => {
        void (async () => {
          if (settled) return;
          const snap = await fetchSnapshot();
          if (snap && !settled) maybeTerminal(snap);
        })();
      }, POLL_MS);
    };

    const onRealtimeBroken = async (status: string, err: Error | undefined) => {
      if (import.meta.env.DEV) {
        console.warn(
          '[Phil job] Realtime unavailable; using poll fallback.',
          status,
          err?.message ?? err,
        );
      }
      if (channel) {
        closeRealtimeChannel(channel);
        channel = null;
      }
      try {
        await snapshotInvokeMaybeTerminal();
      } catch (e) {
        finishErr(e instanceof Error ? e : new Error('Phil job failed to start.'));
        return;
      }
      if (!settled) startPolling();
    };

    const replayAndSubscribeStream = async () => {
      const handler = options?.onStreamEvent;
      if (!handler) return;

      const { data, error } = await supabase
        .from('phil_job_stream_events')
        .select('id,job_id,event_type,payload')
        .eq('job_id', jobId)
        .order('id', { ascending: true });

      if (error && import.meta.env.DEV) {
        console.warn('[Phil job stream] replay failed', error.message);
      }
      for (const raw of data ?? []) {
        if (settled) return;
        handler(normalizePhilJobStreamRow(raw as unknown as Record<string, unknown>));
      }
      if (settled) return;

      streamChannel = openRealtimeChannel(`phil-job-stream-${jobId}`);
      streamChannel
        ?.on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'phil_job_stream_events',
            filter: `job_id=eq.${jobId}`,
          },
          (payload) => {
            if (settled) return;
            handler(normalizePhilJobStreamRow(payload.new as Record<string, unknown>));
          },
        )
        .subscribe((status, err) => {
          if (status === 'CHANNEL_ERROR' && import.meta.env.DEV) {
            console.warn('[Phil job stream] channel error', err?.message ?? err);
          }
        });
    };

    channel = openRealtimeChannel(`phil-job-${jobId}`);
    channel
      ?.on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'phil_jobs',
          filter: `id=eq.${jobId}`,
        },
        (payload) => {
          maybeTerminal(payload.new as { status?: string; result?: unknown; id?: string });
        },
      )
      .subscribe(async (status, err) => {
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          await onRealtimeBroken(status, err);
          return;
        }
        if (status !== 'SUBSCRIBED' || started) return;
        started = true;

        try {
          await replayAndSubscribeStream();
          await snapshotInvokeMaybeTerminal();
        } catch (e) {
          finishErr(e instanceof Error ? e : new Error('Phil job failed to start.'));
        }
      });

    signal?.addEventListener('abort', onAbort);
    timeoutId = setTimeout(() => finishErr(new Error('Phil job timed out.')), 600_000);
  });
}
