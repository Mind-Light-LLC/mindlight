import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { useScrollToTarget, useWideLayout } from './useDocsLayout';

describe('useDocsLayout', () => {
  it('tracks matchMedia changes for wide layout', () => {
    let listener: (() => void) | null = null;
    const mql = {
      matches: true,
      addEventListener: vi.fn((_event: string, fn: () => void) => {
        listener = fn;
      }),
      removeEventListener: vi.fn(),
    };
    const origMatchMedia = window.matchMedia;
    window.matchMedia = vi.fn(() => mql as unknown as MediaQueryList);
    try {
      const { result, unmount } = renderHook(() => useWideLayout());
      expect(result.current).toBe(true);
      mql.matches = false;
      act(() => {
        listener?.();
      });
      expect(result.current).toBe(false);
      unmount();
      expect(mql.removeEventListener).toHaveBeenCalled();
    } finally {
      window.matchMedia = origMatchMedia;
    }
  });

  it('scrolls to hash target or fallback id', () => {
    const el = document.createElement('div');
    el.id = 'errors';
    el.scrollIntoView = vi.fn();
    document.body.appendChild(el);
    try {
      renderHook(() => useScrollToTarget('#errors', null));
      expect(el.scrollIntoView).toHaveBeenCalledWith({ block: 'start' });
    } finally {
      el.remove();
    }
  });
});
