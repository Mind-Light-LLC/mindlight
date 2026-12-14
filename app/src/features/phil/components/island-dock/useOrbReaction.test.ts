import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ORB_REACTIONS, useOrbReaction } from './useOrbReaction';
import { orbStatusLine } from './philOrbState';

describe('useOrbReaction', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('starts with no reaction', () => {
    const { result } = renderHook(() => useOrbReaction());
    expect(result.current.reaction).toBe('');
  });

  it('picks a real reaction on hover', () => {
    const { result } = renderHook(() => useOrbReaction());
    act(() => result.current.react());
    expect(ORB_REACTIONS).toContain(result.current.reaction);
  });

  it('ignores a hover while one is already running', () => {
    const { result } = renderHook(() => useOrbReaction());
    act(() => result.current.react());
    const first = result.current.reaction;

    act(() => result.current.react());
    expect(result.current.reaction).toBe(first);
  });

  it('clears on the fallback timer even with no animationend', () => {
    const { result } = renderHook(() => useOrbReaction());
    act(() => result.current.react());
    expect(result.current.reaction).not.toBe('');

    act(() => vi.advanceTimersByTime(1400));
    expect(result.current.reaction).toBe('');
  });

  /**
   * The rule that makes the orb read as alive. Run enough rounds that a
   * repeat-allowing implementation would almost certainly trip it: with six
   * moves, the odds of 40 consecutive draws never repeating by luck are about
   * (5/6)^40, roughly 1 in 1400.
   */
  it('never plays the same reaction twice running', () => {
    const { result } = renderHook(() => useOrbReaction());
    const seen: string[] = [];

    for (let i = 0; i < 40; i += 1) {
      act(() => result.current.react());
      seen.push(result.current.reaction);
      act(() => vi.advanceTimersByTime(1400));
    }

    const repeats = seen.filter((move, i) => i > 0 && move === seen[i - 1]);
    expect(repeats).toEqual([]);
    expect(new Set(seen).size).toBeGreaterThan(1);
  });
});

describe('orbStatusLine', () => {
  it('says nothing when idle, in either scene', () => {
    expect(orbStatusLine('idle', 'evening')).toBe('');
    expect(orbStatusLine('idle', 'morning')).toBe('');
  });

  it('still speaks up for the states that carry signal', () => {
    expect(orbStatusLine('thinking', 'evening')).toBe('Working on it');
    expect(orbStatusLine('responding', 'evening')).toBe('Writing back');
  });

  /**
   * The bar carries only the chat (2026-10-27): the approval count lives on
   * Home under Needs you and on the Chats badge, never on the bar. The orb
   * still turns amber; the number is not printed beside Phil.
   */
  it('never prints the approval count', () => {
    expect(orbStatusLine('attention', 'evening', 3)).toBe('');
    expect(orbStatusLine('attention', 'morning', 1)).toBe('');
  });
});
