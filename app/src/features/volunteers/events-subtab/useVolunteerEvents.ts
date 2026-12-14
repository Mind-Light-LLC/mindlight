import { useCallback, useEffect, useMemo, useState } from 'react';

import { eventsApi } from '@api';

import { splitEventsByDate, type SplitEvents, type VolunteerEventRecord } from './volunteerEvents';

export interface VolunteerEventsState extends SplitEvents {
  loading: boolean;
  /** A message to show the user, or null. Never a swallowed failure. */
  error: string | null;
  /** True once a fetch has resolved and returned no rows at all. */
  isEmpty: boolean;
  refresh: () => void;
}

/**
 * The org's real events, split into what is ahead and what already happened.
 *
 * Reads `nonprofit_events` through the `@api` barrel (`eventsApi.list`), which
 * is org-scoped by `nonprofit_id` and covered by `src/api/domains/events.test.ts`.
 *
 * The api client NEVER THROWS: it returns `{ data, error }` and swallows the
 * rejection, so awaiting it without reading `error` reports a false success on
 * a failed query. That is why the error branch below is explicit rather than a
 * try/catch.
 */
export const useVolunteerEvents = (nonprofitId?: string | null): VolunteerEventsState => {
  const [events, setEvents] = useState<VolunteerEventRecord[]>([]);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!nonprofitId) {
      setEvents([]);
      setLoading(false);
      setLoaded(false);
      return;
    }

    setLoading(true);
    const { data, error: queryError } = await eventsApi.list(nonprofitId);

    if (queryError) {
      setEvents([]);
      setError('We could not load your events. Try again in a moment.');
    } else {
      setEvents((data ?? []) as VolunteerEventRecord[]);
      setError(null);
    }

    setLoaded(true);
    setLoading(false);
  }, [nonprofitId]);

  useEffect(() => {
    void load();
  }, [load]);

  // "now" is read when the rows change, not on a timer. An event that starts
  // while the tab is open therefore stays under Upcoming until the next fetch,
  // which is the same staleness every other subtab here carries and is why
  // `splitEventsByDate` takes the clock as an argument rather than reading it.
  const split = useMemo(() => splitEventsByDate(events, new Date().toISOString()), [events]);

  return {
    ...split,
    loading,
    error,
    isEmpty: loaded && !error && events.length === 0,
    refresh: () => {
      void load();
    },
  };
};
