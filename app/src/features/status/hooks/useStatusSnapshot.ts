import { useCallback, useEffect, useRef, useState } from 'react';
import { statusPublicApi, type StatusSnapshot } from '@api/domains/statusPublic';

/** Auto-refresh cadence. Matches the sampler so the page cannot lag a tick. */
const REFRESH_MS = 60_000;

export type StatusSnapshotState = {
  snapshot: StatusSnapshot | null;
  loading: boolean;
  error: string | null;
  refresh: () => void;
};

/**
 * Loads the public status snapshot and re-polls on an interval.
 *
 * The error path matters more here than on an ordinary page: this is the page
 * a visitor opens precisely when things are broken, so a failed fetch is itself
 * information and is surfaced rather than retried silently.
 */
export function useStatusSnapshot(): StatusSnapshotState {
  const [snapshot, setSnapshot] = useState<StatusSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const load = useCallback(async () => {
    try {
      const next = await statusPublicApi.snapshot();
      if (!mounted.current) return;
      setSnapshot(next);
      setError(null);
    } catch (err) {
      if (!mounted.current) return;
      // Deliberately NOT err.message. This renders on a public page, and a raw
      // exception string ("Cannot read properties of null") tells a visitor
      // nothing and looks like a second failure on top of the first. The detail
      // goes to the console for whoever is debugging.
      console.error('[status] snapshot fetch failed', err);
      setError('The status service did not respond.');
    } finally {
      if (mounted.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    void load();
    const timer = window.setInterval(() => void load(), REFRESH_MS);
    return () => {
      mounted.current = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const refresh = useCallback(() => {
    setLoading(true);
    void load();
  }, [load]);

  return { snapshot, loading, error, refresh };
}
