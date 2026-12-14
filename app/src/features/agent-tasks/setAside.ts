import { useCallback, useState } from 'react';

/**
 * "Not now": a pending approval set aside by ONE viewer, until tomorrow morning.
 *
 * It changes nothing on the record. The work item stays `pending_approval`,
 * every other approver still sees it, and it comes back on its own at 8am the
 * next day (local time) or when the viewer brings it back. That is the whole
 * difference from Decline, which resolves the item for everyone.
 *
 * Kept in this browser only, per organization and per viewer, because it is a
 * personal convenience and not state anyone else should read. Storage can be
 * missing or throw (private windows, blocked site data); every read and write
 * is guarded, and a failure just means nothing is set aside.
 */

const PREFIX = 'ml.tasks.setAside.v1';
const RETURN_HOUR = 8;

export type SetAsideMap = Record<string, number>;

export function setAsideStorageKey(nonprofitId: string, userId: string | null): string {
  return `${PREFIX}.${nonprofitId}.${userId ?? 'anonymous'}`;
}

/** The next 8am local time strictly after `now`. */
export function setAsideUntil(now: Date): number {
  const until = new Date(now.getTime());
  until.setHours(RETURN_HOUR, 0, 0, 0);
  if (until.getTime() <= now.getTime()) until.setDate(until.getDate() + 1);
  return until.getTime();
}

/** Parses a stored map, dropping anything malformed or already expired. */
export function parseSetAside(raw: string | null, nowMs: number): SetAsideMap {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return {};
    const live: SetAsideMap = {};
    for (const [id, until] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof until === 'number' && Number.isFinite(until) && until > nowMs) live[id] = until;
    }
    return live;
  } catch {
    return {};
  }
}

function readStore(key: string, nowMs: number): SetAsideMap {
  try {
    return parseSetAside(window.localStorage.getItem(key), nowMs);
  } catch {
    return {};
  }
}

function writeStore(key: string, map: SetAsideMap): void {
  try {
    if (Object.keys(map).length === 0) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, JSON.stringify(map));
  } catch {
    // Storage unavailable: the set-aside lasts for this page view only.
  }
}

export interface SetAsideState {
  /** Record ids this viewer has set aside, still in force. */
  ids: ReadonlySet<string>;
  setAside: (recordId: string) => void;
  bringBack: (recordId: string) => void;
}

export function useSetAside(nonprofitId: string, userId: string | null): SetAsideState {
  const key = setAsideStorageKey(nonprofitId, userId);
  const [map, setMap] = useState<SetAsideMap>(() => readStore(key, Date.now()));
  const [loadedKey, setLoadedKey] = useState(key);
  // A different organization or viewer reads its own set, never the last one's.
  if (loadedKey !== key) {
    setLoadedKey(key);
    setMap(readStore(key, Date.now()));
  }

  const setAside = useCallback(
    (recordId: string) => {
      setMap((current) => {
        const next = { ...current, [recordId]: setAsideUntil(new Date()) };
        writeStore(key, next);
        return next;
      });
    },
    [key],
  );

  const bringBack = useCallback(
    (recordId: string) => {
      setMap((current) => {
        const next = { ...current };
        delete next[recordId];
        writeStore(key, next);
        return next;
      });
    },
    [key],
  );

  const nowMs = Date.now();
  const ids = new Set(
    Object.entries(map)
      .filter(([, until]) => until > nowMs)
      .map(([id]) => id),
  );
  return { ids, setAside, bringBack };
}
