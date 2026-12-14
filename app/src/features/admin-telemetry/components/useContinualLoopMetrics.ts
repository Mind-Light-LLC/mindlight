import { useCallback, useEffect, useState } from 'react';
import { continualLoopMetricsApi, type ContinualLoopMetrics } from '@api';

/**
 * useContinualLoopMetrics
 *
 * Thin, typed read hook for the continual-loop health snapshot. One-shot load
 * on mount (this is an admin snapshot, not a poller) with a manual reload for
 * the error-state retry. All data flows through the @api barrel; the hook never
 * touches Supabase directly and never writes.
 *
 * In component tests the underlying continualLoopMetricsApi.fetch is mocked, so
 * the dashboard's panels can be asserted against fabricated metrics. The live
 * query is exercised only once the gated Wave 0/1 migrations are applied and
 * this view is deployed.
 */

export type ContinualLoopMetricsState =
  | { kind: 'loading' }
  | { kind: 'empty' }
  | { kind: 'error'; message: string }
  | { kind: 'ready'; metrics: ContinualLoopMetrics };

export const useContinualLoopMetrics = (): {
  state: ContinualLoopMetricsState;
  reload: () => void;
} => {
  const [state, setState] = useState<ContinualLoopMetricsState>({ kind: 'loading' });

  const load = useCallback(async () => {
    try {
      const metrics = await continualLoopMetricsApi.fetch();
      if (!metrics) {
        setState({ kind: 'empty' });
        return;
      }
      setState({ kind: 'ready', metrics });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'failed to load continual loop metrics';
      setState({ kind: 'error', message });
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      await load();
      if (cancelled) return;
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [load]);

  const reload = useCallback(() => {
    setState({ kind: 'loading' });
    void load();
  }, [load]);

  return { state, reload };
};
