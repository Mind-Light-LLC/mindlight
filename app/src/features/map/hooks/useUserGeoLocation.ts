import { useCallback, useEffect, useRef, useState } from 'react';

export type GeoLocationStatus =
  | 'idle' // hasn't been requested yet
  | 'pending' // browser prompt is showing
  | 'granted' // got coordinates from the browser
  | 'denied' // user blocked or browser unsupported
  | 'manual'; // user picked a state from the fallback dropdown

export interface UserGeoLocation {
  status: GeoLocationStatus;
  coords: [number, number] | null; // [lng, lat]
  source: 'browser' | 'manual' | null;
  /** Trigger the browser prompt. Resolves once status is final (granted/denied). */
  request: () => Promise<GeoLocationStatus>;
  /** Set coords manually (e.g. from the state-picker fallback). */
  setManual: (coords: [number, number]) => void;
  /** Reset to idle so the dial can re-prompt. */
  reset: () => void;
}

const SESSION_STORAGE_KEY = 'mindlight.userGeoLocation.v1';

interface PersistedLocation {
  status: GeoLocationStatus;
  coords: [number, number] | null;
  source: 'browser' | 'manual' | null;
}

function readPersisted(): PersistedLocation | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedLocation;
    return parsed;
  } catch {
    return null;
  }
}

function writePersisted(value: PersistedLocation) {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(value));
  } catch {
    /* ignore quota / disabled storage */
  }
}

/**
 * Phase 9 — single source of truth for the user's location used by the zoom dial.
 * The hook tries the browser geolocation API once per session, persisting the result
 * (and the user's manual fallback if they pick a state) so subsequent dial taps don't
 * re-prompt. Per the user spec: if the user denies geolocation, the UI shows a
 * state-picker that calls `setManual` to feed the same single source of truth.
 */
export function useUserGeoLocation(): UserGeoLocation {
  const persisted = useRef<PersistedLocation | null>(null);
  if (persisted.current === null) {
    persisted.current = readPersisted();
  }
  const [status, setStatus] = useState<GeoLocationStatus>(persisted.current?.status ?? 'idle');
  const [coords, setCoords] = useState<[number, number] | null>(persisted.current?.coords ?? null);
  const [source, setSource] = useState<'browser' | 'manual' | null>(
    persisted.current?.source ?? null,
  );

  useEffect(() => {
    writePersisted({ status, coords, source });
  }, [status, coords, source]);

  const request = useCallback(async (): Promise<GeoLocationStatus> => {
    if (typeof window === 'undefined' || !('geolocation' in navigator)) {
      setStatus('denied');
      setSource(null);
      return 'denied';
    }
    if (status === 'granted' || status === 'manual') return status;
    setStatus('pending');
    return new Promise<GeoLocationStatus>((resolve) => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const next: [number, number] = [position.coords.longitude, position.coords.latitude];
          setCoords(next);
          setSource('browser');
          setStatus('granted');
          resolve('granted');
        },
        () => {
          setStatus('denied');
          setSource(null);
          resolve('denied');
        },
        { enableHighAccuracy: false, maximumAge: 60_000, timeout: 10_000 },
      );
    });
  }, [status]);

  const setManual = useCallback((next: [number, number]) => {
    setCoords(next);
    setSource('manual');
    setStatus('manual');
  }, []);

  const reset = useCallback(() => {
    setCoords(null);
    setSource(null);
    setStatus('idle');
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
      } catch {
        /* noop */
      }
    }
  }, []);

  return { status, coords, source, request, setManual, reset };
}
