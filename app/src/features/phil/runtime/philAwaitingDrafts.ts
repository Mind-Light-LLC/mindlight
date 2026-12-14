import { useEffect, useSyncExternalStore } from 'react';

/**
 * Which staged drafts on screen still wait for a person's yes.
 *
 * A staged draft keeps its approval in component state (PhilStagedCommitCard),
 * so nothing outside the card could tell that one was waiting. Each card now
 * registers itself while it can be approved and is not approved yet, and drops
 * out when it is approved or unmounts. The composer orb reads the count to show
 * "waiting on you" (the Phil window mockup's orb states, 2026-11-13).
 *
 * Module state on purpose: it is per tab and display only; nothing is stored.
 */
const waiting = new Set<string>();
const listeners = new Set<() => void>();

/** Mark one draft as waiting (or not). Notifies only when the set changes. */
export function setDraftAwaiting(id: string, awaiting: boolean): void {
  if (awaiting === waiting.has(id)) return;
  if (awaiting) waiting.add(id);
  else waiting.delete(id);
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function waitingCount(): number {
  return waiting.size;
}

/** How many drafts on screen wait for approval right now. */
export function usePhilAwaitingDraftCount(): number {
  return useSyncExternalStore(subscribe, waitingCount, waitingCount);
}

/** Register a draft as waiting while `awaiting` holds; it drops out on unmount. */
export function usePhilAwaitingDraft(id: string, awaiting: boolean): void {
  useEffect(() => {
    setDraftAwaiting(id, awaiting);
    return () => setDraftAwaiting(id, false);
  }, [id, awaiting]);
}
