import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FederatedNonprofit } from '@lib/nonprofitFederatedSearch';
import {
  clearHeroSearch,
  emitHeroSearch,
  getHeroSearch,
  resetHeroSearch,
  subscribeHeroSearch,
  useHeroSearch,
  useHeroSearchEmitter,
} from './heroSearchSignal';

const org = { id: 'np_1', name: 'Rivertown Youth Collective' } as FederatedNonprofit;

afterEach(() => resetHeroSearch());

describe('heroSearchSignal', () => {
  it('starts idle and notifies subscribers on emit', () => {
    expect(getHeroSearch()).toEqual({ status: 'idle' });
    const listener = vi.fn();
    const off = subscribeHeroSearch(listener);
    const source = Symbol('a');
    emitHeroSearch({ status: 'searching', query: 'river' }, source);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(getHeroSearch()).toEqual({ status: 'searching', query: 'river' });
    off();
    emitHeroSearch({ status: 'found', org, picked: false }, source);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('only clears a signal the same source wrote', () => {
    const hero = Symbol('hero');
    const closing = Symbol('closing');
    emitHeroSearch({ status: 'found', org, picked: true }, hero);
    clearHeroSearch(closing);
    expect(getHeroSearch().status).toBe('found');
    clearHeroSearch(hero);
    expect(getHeroSearch()).toEqual({ status: 'idle' });
  });

  it('useHeroSearch re-renders with the latest state', () => {
    const { result } = renderHook(() => useHeroSearch());
    expect(result.current.status).toBe('idle');
    act(() => emitHeroSearch({ status: 'searching', query: 'rive' }, Symbol('x')));
    expect(result.current).toEqual({ status: 'searching', query: 'rive' });
  });

  it('an emitter clears its own signal on unmount, and leaves a peer alone', () => {
    const peer = renderHook(() => useHeroSearchEmitter());
    const mine = renderHook(() => useHeroSearchEmitter());
    act(() => mine.result.current.found(org));
    expect(getHeroSearch()).toEqual({ status: 'found', org, picked: false });
    peer.unmount();
    expect(getHeroSearch().status).toBe('found');
    mine.unmount();
    expect(getHeroSearch()).toEqual({ status: 'idle' });
  });
});
