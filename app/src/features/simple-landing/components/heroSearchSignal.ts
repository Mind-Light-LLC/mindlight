import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';

/**
 * heroSearchSignal carries what the visitor is searching for from
 * NonprofitPicker to PhilHeroShowcase, so the Phil card on the hero can read
 * THEIR organization instead of playing its canned script.
 *
 * It is a module store rather than a prop or a context because the two are
 * siblings under SimpleNonprofitLanding, which this cell does not own. The
 * picker always emits; nothing is opt-in. The same picker also sits lower on
 * the page (ClosingScene) and in onboarding, and that is harmless: lower on
 * the page the hero is scrolled away, and onboarding never mounts the hero.
 *
 * Ownership is per picker instance. A picker only clears the signal it wrote,
 * so the ClosingScene picker mounting with an empty box never wipes what the
 * visitor typed into the hero one. A picker clears its signal on unmount, so
 * leaving onboarding never strands an old organization on the homepage.
 */

export type HeroSearchState =
  | { status: 'idle' }
  | { status: 'searching'; query: string }
  | { status: 'found'; org: FederatedNonprofit; picked: boolean };

const IDLE: HeroSearchState = { status: 'idle' };

let state: HeroSearchState = IDLE;
let owner: symbol | null = null;
const listeners = new Set<() => void>();

function set(next: HeroSearchState, source: symbol | null): void {
  state = next;
  owner = source;
  listeners.forEach((listener) => listener());
}

export function getHeroSearch(): HeroSearchState {
  return state;
}

export function subscribeHeroSearch(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function emitHeroSearch(next: HeroSearchState, source: symbol): void {
  set(next, next.status === 'idle' ? null : source);
}

/** Clears the signal only if `source` wrote it. */
export function clearHeroSearch(source: symbol): void {
  if (owner === source && state.status !== 'idle') set(IDLE, null);
}

/** Test seam: back to idle with no owner. */
export function resetHeroSearch(): void {
  set(IDLE, null);
}

export function useHeroSearch(): HeroSearchState {
  return useSyncExternalStore(subscribeHeroSearch, getHeroSearch, () => IDLE);
}

export interface HeroSearchEmitter {
  searching: (query: string) => void;
  found: (org: FederatedNonprofit, picked?: boolean) => void;
  clear: () => void;
}

/** One picker instance's handle on the signal; clears it on unmount. */
export function useHeroSearchEmitter(): HeroSearchEmitter {
  const sourceRef = useRef<symbol>(Symbol('nonprofit-picker'));
  useEffect(() => {
    const source = sourceRef.current;
    return () => clearHeroSearch(source);
  }, []);
  return useMemo(() => {
    const source = sourceRef.current;
    return {
      searching: (query) => emitHeroSearch({ status: 'searching', query }, source),
      found: (org, picked = false) => emitHeroSearch({ status: 'found', org, picked }, source),
      clear: () => clearHeroSearch(source),
    };
  }, []);
}
