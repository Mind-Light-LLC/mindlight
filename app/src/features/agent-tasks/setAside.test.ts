import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { parseSetAside, setAsideStorageKey, setAsideUntil, useSetAside } from './setAside';

describe('setAside', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('returns at 8am, today if it is still early, otherwise tomorrow', () => {
    const early = new Date(2026, 9, 11, 6, 30);
    expect(new Date(setAsideUntil(early))).toEqual(new Date(2026, 9, 11, 8, 0));
    const late = new Date(2026, 9, 11, 15, 0);
    expect(new Date(setAsideUntil(late))).toEqual(new Date(2026, 9, 12, 8, 0));
    const exactly = new Date(2026, 9, 11, 8, 0);
    expect(new Date(setAsideUntil(exactly))).toEqual(new Date(2026, 9, 12, 8, 0));
  });

  it('drops malformed and expired entries when reading', () => {
    const now = 1_000;
    expect(parseSetAside(null, now)).toEqual({});
    expect(parseSetAside('not json', now)).toEqual({});
    expect(parseSetAside('[1,2]', now)).toEqual({});
    expect(parseSetAside(JSON.stringify({ a: 2_000, b: 500, c: 'later', d: null }), now)).toEqual({
      a: 2_000,
    });
  });

  it('keeps each organization and viewer apart', () => {
    expect(setAsideStorageKey('org-1', 'user-1')).not.toBe(setAsideStorageKey('org-2', 'user-1'));
    expect(setAsideStorageKey('org-1', 'user-1')).not.toBe(setAsideStorageKey('org-1', 'user-2'));
  });

  it('sets aside, persists for this viewer, and brings back', () => {
    const { result, rerender } = renderHook(() => useSetAside('org-1', 'user-1'));
    expect(result.current.ids.size).toBe(0);

    act(() => result.current.setAside('work_item:wi-1'));
    expect(result.current.ids.has('work_item:wi-1')).toBe(true);
    const stored = window.localStorage.getItem(setAsideStorageKey('org-1', 'user-1'));
    expect(stored).toContain('work_item:wi-1');

    const other = renderHook(() => useSetAside('org-1', 'user-2'));
    expect(other.result.current.ids.size).toBe(0);

    act(() => result.current.bringBack('work_item:wi-1'));
    rerender();
    expect(result.current.ids.has('work_item:wi-1')).toBe(false);
    expect(window.localStorage.getItem(setAsideStorageKey('org-1', 'user-1'))).toBeNull();
  });

  it('still works for the page view when storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { result } = renderHook(() => useSetAside('org-1', 'user-1'));
    act(() => result.current.setAside('work_item:wi-1'));
    expect(result.current.ids.has('work_item:wi-1')).toBe(true);
  });
});
