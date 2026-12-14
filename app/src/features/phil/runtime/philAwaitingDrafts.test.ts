import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  setDraftAwaiting,
  usePhilAwaitingDraft,
  usePhilAwaitingDraftCount,
} from './philAwaitingDrafts';

afterEach(() => {
  for (const id of ['a', 'b', 'card']) setDraftAwaiting(id, false);
});

describe('philAwaitingDrafts', () => {
  it('counts each waiting draft once and updates readers when the set changes', () => {
    const { result } = renderHook(() => usePhilAwaitingDraftCount());
    expect(result.current).toBe(0);
    act(() => setDraftAwaiting('a', true));
    act(() => setDraftAwaiting('a', true));
    act(() => setDraftAwaiting('b', true));
    expect(result.current).toBe(2);
    act(() => setDraftAwaiting('a', false));
    expect(result.current).toBe(1);
  });

  it('registers a draft only while it waits, and drops it on approval or unmount', () => {
    const count = renderHook(() => usePhilAwaitingDraftCount());
    const draft = renderHook(({ awaiting }) => usePhilAwaitingDraft('card', awaiting), {
      initialProps: { awaiting: true },
    });
    expect(count.result.current).toBe(1);
    draft.rerender({ awaiting: false });
    expect(count.result.current).toBe(0);
    draft.rerender({ awaiting: true });
    expect(count.result.current).toBe(1);
    draft.unmount();
    expect(count.result.current).toBe(0);
  });
});
