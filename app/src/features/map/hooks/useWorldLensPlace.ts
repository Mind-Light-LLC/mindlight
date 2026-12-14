/**
 * The opened place: its report, an optional comparison place, and the
 * viewer-local follow list. Follow is remembered in this browser only and
 * says so; nothing here writes to a server.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  loadPlaceReport,
  loadPlaceTiles,
  type PlaceReport,
  type PlaceTile,
  type WorldLensPlaceRef,
} from '../utils/worldLensPlace';

export type WorldLensPlaceState = {
  status: 'idle' | 'loading' | 'ready' | 'error';
  place: WorldLensPlaceRef | null;
  report: PlaceReport | null;
  error: string | null;
  comparing: boolean;
  compare: { place: WorldLensPlaceRef; tiles: PlaceTile[] } | null;
  followed: boolean;
};

const FOLLOW_KEY = 'world-lens:followed-places';

function readFollowed(): Set<string> {
  try {
    const raw = window.localStorage.getItem(FOLLOW_KEY);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeFollowed(ids: Set<string>): void {
  try {
    window.localStorage.setItem(FOLLOW_KEY, JSON.stringify(Array.from(ids)));
  } catch {
    /* a private window or blocked storage keeps the follow for this view only */
  }
}

const IDLE: WorldLensPlaceState = {
  status: 'idle',
  place: null,
  report: null,
  error: null,
  comparing: false,
  compare: null,
  followed: false,
};

/** `clicked` is the latest shaded country the canvas reported; null clears the sheet. */
export function useWorldLensPlace(clicked: WorldLensPlaceRef | null) {
  const [state, setState] = useState<WorldLensPlaceState>(IDLE);
  const seqRef = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;

  const open = useCallback((place: WorldLensPlaceRef) => {
    const seq = ++seqRef.current;
    setState({ ...IDLE, status: 'loading', place, followed: readFollowed().has(place.id) });
    void loadPlaceReport(place).then(({ report, error }) => {
      if (seq !== seqRef.current) return;
      setState((prev) => ({
        ...prev,
        status: report ? 'ready' : 'error',
        report,
        error: error?.message ?? null,
      }));
    });
  }, []);

  useEffect(() => {
    const current = stateRef.current;
    if (!clicked) {
      seqRef.current += 1;
      setState(IDLE);
      return;
    }
    if (current.comparing && current.place && clicked.id !== current.place.id) {
      const seq = seqRef.current;
      void loadPlaceTiles(clicked.id).then(({ tiles }) => {
        if (seq !== seqRef.current) return;
        setState((prev) => ({ ...prev, comparing: false, compare: { place: clicked, tiles } }));
      });
      return;
    }
    if (current.place?.id !== clicked.id) open(clicked);
  }, [clicked, open]);

  const toggleFollow = useCallback(() => {
    setState((prev) => {
      if (!prev.place) return prev;
      const ids = readFollowed();
      if (ids.has(prev.place.id)) ids.delete(prev.place.id);
      else ids.add(prev.place.id);
      writeFollowed(ids);
      return { ...prev, followed: ids.has(prev.place.id) };
    });
  }, []);

  const startCompare = useCallback(() => {
    setState((prev) => ({
      ...prev,
      comparing: !prev.comparing,
      compare: prev.comparing ? prev.compare : null,
    }));
  }, []);

  const retry = useCallback(() => {
    if (stateRef.current.place) open(stateRef.current.place);
  }, [open]);

  return { state, toggleFollow, startCompare, retry };
}
