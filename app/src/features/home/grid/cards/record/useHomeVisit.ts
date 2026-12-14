/**
 * Records that the signed-in viewer opened Home once per session and reads the
 * visit before it (`workspacePageVisitsApi.markVisited`), unless `HomePageData`
 * already supplied `lastVisit`. Shared across `useSinceState`, `SinceFace` and
 * `since` expanded stencil so mounting or opening the card never overwrites `previousVisitAt`.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { workspacePageVisitsApi, type PageVisitErrorCode } from '@api';
import type { HomeLastVisit } from '../../data/HomePageDataProvider';

interface VisitEntry {
  visit: HomeLastVisit;
  inFlight: boolean;
  listeners: Set<() => void>;
}

export interface HomeVisitState {
  visit: HomeLastVisit;
  retryVisit: () => void;
}

const ABSENT: HomeLastVisit = { state: 'absent' };
const LOADING: HomeLastVisit = { state: 'loading' };
const NOOP = () => undefined;
const entries = new Map<string, VisitEntry>();

const isUnrecorded = (code: PageVisitErrorCode): boolean =>
  code === 'not_available' || code === 'signed_out';

function getOrCreate(key: string): VisitEntry {
  let entry = entries.get(key);
  if (!entry) {
    entry = { visit: LOADING, inFlight: false, listeners: new Set() };
    entries.set(key, entry);
  }
  return entry;
}

function startMarkVisit(key: string, nonprofitId: string): void {
  const entry = getOrCreate(key);
  if (entry.inFlight) return;
  entry.inFlight = true;
  entry.visit = LOADING;
  entry.listeners.forEach((fn) => fn());
  void workspacePageVisitsApi
    .markVisited(nonprofitId, 'home')
    .then((res) => {
      if (entries.get(key) !== entry) return;
      entry.inFlight = false;
      entry.visit = res.error
        ? isUnrecorded(res.error.code)
          ? ABSENT
          : { state: 'failed', error: res.error.message }
        : { state: 'ready', at: res.data?.previousVisitAt ?? null };
      entry.listeners.forEach((fn) => fn());
    })
    .catch((err: unknown) => {
      if (entries.get(key) !== entry) return;
      entry.inFlight = false;
      entry.visit = {
        state: 'failed',
        error: err instanceof Error ? err.message : 'Your last visit could not be loaded.',
      };
      entry.listeners.forEach((fn) => fn());
    });
}

/** Clears the session visit cache between tests. */
export function resetHomeVisitStore(): void {
  entries.clear();
}

export function useHomeVisit(
  nonprofitId: string,
  provided: HomeLastVisit,
  userId: string | null,
): HomeVisitState {
  const active = provided.state === 'absent' && Boolean(userId) && nonprofitId.trim().length > 0;
  const key = active && userId ? `${userId}:${nonprofitId}` : null;

  const subscribe = useCallback(
    (listener: () => void) => {
      if (!key) return NOOP;
      const entry = getOrCreate(key);
      entry.listeners.add(listener);
      return () => {
        entry.listeners.delete(listener);
      };
    },
    [key],
  );

  const getSnapshot = useCallback((): HomeLastVisit => {
    if (provided.state !== 'absent') return provided;
    return key ? getOrCreate(key).visit : ABSENT;
  }, [key, provided]);

  const visit = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    if (key) {
      const entry = getOrCreate(key);
      if (entry.visit.state === 'loading' && !entry.inFlight) startMarkVisit(key, nonprofitId);
    }
  }, [key, nonprofitId]);

  const retryVisit = useCallback(() => {
    if (key && getOrCreate(key).visit.state === 'failed') startMarkVisit(key, nonprofitId);
  }, [key, nonprofitId]);

  return { visit, retryVisit };
}
