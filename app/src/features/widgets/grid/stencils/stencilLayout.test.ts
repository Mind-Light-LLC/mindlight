// @vitest-environment jsdom
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSize, CardSizeClass } from '../gridTypes';
import {
  countText,
  faceHeight,
  hasFoot,
  isSide,
  isTight,
  rowCapacity,
  usePhoneScreen,
} from './stencilLayout';
import type { StencilView } from './stencilTypes';

function makeView(
  sizeClass: CardSizeClass,
  size: CardSize,
  options: { stale?: boolean; phone?: boolean } = {},
): StencilView {
  return {
    size,
    sizeClass,
    visibility: 'full',
    ...options,
  };
}

const VIEW_1X1 = makeView('1x1', { colSpan: 1, rowSpan: 1 });
const VIEW_WIDE = makeView('wide', { colSpan: 2, rowSpan: 1 });
const VIEW_TALL = makeView('tall', { colSpan: 1, rowSpan: 2 });
const VIEW_LARGE = makeView('large', { colSpan: 2, rowSpan: 2 });

describe('stencilLayout helpers', () => {
  it('computes faceHeight across row spans, phone budgets, and stale states', () => {
    expect(faceHeight(VIEW_1X1)).toBe(102);
    expect(faceHeight({ ...VIEW_1X1, phone: true })).toBe(86);
    expect(faceHeight({ ...VIEW_1X1, stale: true })).toBe(58);
    expect(faceHeight({ ...VIEW_1X1, stale: true, phone: true })).toBe(34);

    expect(faceHeight(VIEW_TALL)).toBe(288);
    expect(faceHeight(VIEW_LARGE)).toBe(288);
    expect(faceHeight({ ...VIEW_LARGE, phone: true })).toBe(272);
    expect(faceHeight({ ...VIEW_LARGE, stale: true })).toBe(244);
    expect(faceHeight({ ...VIEW_LARGE, stale: true, phone: true })).toBe(220);

    expect(faceHeight(makeView('large', { colSpan: 2, rowSpan: 3 }))).toBe(474);
    expect(faceHeight(makeView('1x1', { colSpan: 1, rowSpan: 0 }))).toBe(102);
    expect(faceHeight(makeView('1x1', { colSpan: 1, rowSpan: -1 }))).toBe(102);
  });

  it('detects wide side-by-side layout and multi-row foot room', () => {
    expect(isSide(VIEW_WIDE)).toBe(true);
    expect(isSide(VIEW_1X1)).toBe(false);
    expect(isSide(VIEW_TALL)).toBe(false);
    expect(isSide(VIEW_LARGE)).toBe(false);

    expect(hasFoot(makeView('1x1', { colSpan: 1, rowSpan: 0 }))).toBe(false);
    expect(hasFoot(VIEW_1X1)).toBe(false);
    expect(hasFoot(VIEW_WIDE)).toBe(false);
    expect(hasFoot(VIEW_TALL)).toBe(true);
    expect(hasFoot(makeView('large', { colSpan: 2, rowSpan: 3 }))).toBe(true);
  });

  it('flags tight faces only when stale and one row tall', () => {
    expect(isTight({ ...VIEW_1X1, stale: true })).toBe(true);
    expect(isTight({ ...VIEW_WIDE, stale: true })).toBe(true);
    expect(isTight(VIEW_1X1)).toBe(false);
    expect(isTight({ ...VIEW_1X1, stale: false })).toBe(false);
    expect(isTight({ ...VIEW_TALL, stale: true })).toBe(false);
    expect(isTight({ ...VIEW_LARGE, stale: true })).toBe(false);
    expect(isTight(makeView('1x1', { colSpan: 1, rowSpan: 0 }, { stale: true }))).toBe(false);
  });

  it('calculates rowCapacity across sizes, stale, phone, above offset, and headline flags', () => {
    expect(rowCapacity(VIEW_1X1)).toBe(1);
    expect(rowCapacity(VIEW_WIDE)).toBe(2);
    expect(rowCapacity(VIEW_TALL)).toBe(4);
    expect(rowCapacity(VIEW_LARGE)).toBe(4);

    expect(rowCapacity({ ...VIEW_1X1, stale: true })).toBe(0);
    expect(rowCapacity({ ...VIEW_WIDE, stale: true })).toBe(1);
    expect(rowCapacity({ ...VIEW_TALL, stale: true })).toBe(3);
    expect(rowCapacity({ ...VIEW_LARGE, stale: true })).toBe(3);

    expect(rowCapacity({ ...VIEW_1X1, phone: true })).toBe(0);
    expect(rowCapacity({ ...VIEW_WIDE, phone: true })).toBe(1);
    expect(rowCapacity({ ...VIEW_TALL, phone: true })).toBe(3);
    expect(rowCapacity({ ...VIEW_LARGE, phone: true })).toBe(3);

    expect(rowCapacity({ ...VIEW_1X1, stale: true, phone: true })).toBe(0);
    expect(rowCapacity({ ...VIEW_TALL, stale: true, phone: true })).toBe(2);

    expect(rowCapacity(VIEW_1X1, 0, false)).toBe(2);
    expect(rowCapacity(VIEW_TALL, 0, false)).toBe(5);

    expect(rowCapacity(VIEW_1X1, 58, false)).toBe(1);
    expect(rowCapacity({ ...VIEW_1X1, phone: true }, 58, false)).toBe(0);
    expect(rowCapacity(VIEW_TALL, 16, true)).toBe(3);

    expect(rowCapacity(VIEW_1X1, 500)).toBe(1);
    expect(rowCapacity({ ...VIEW_1X1, stale: true }, 500)).toBe(0);
    expect(rowCapacity({ ...VIEW_1X1, phone: true }, 500)).toBe(0);

    // 27-inch / 4K Option B viewports reveal extra action rows inside taller cards
    const large4k: StencilView = { ...VIEW_LARGE, rowHeight: 261, gap: 17, scale: 1.24 };
    expect(faceHeight(large4k)).toBeGreaterThan(faceHeight(VIEW_LARGE));
    expect(rowCapacity(large4k)).toBeGreaterThan(rowCapacity(VIEW_LARGE));
  });

  it('formats counts with clamping, rounding, and thousands separators', () => {
    expect(countText(0)).toBe('0');
    expect(countText(-4)).toBe('0');
    expect(countText(12.4)).toBe('12');
    expect(countText(12.6)).toBe('13');
    expect(countText(1234)).toBe('1,234');
    expect(countText(1000000)).toBe('1,000,000');
  });
});

describe('usePhoneScreen', () => {
  it('subscribes to the sm media query, reacts to changes, and removes listener on unmount', () => {
    let listener: (() => void) | null = null;
    let matches = true;
    const addEventListener = vi.fn((_type: string, cb: () => void) => {
      listener = cb;
    });
    const removeEventListener = vi.fn((_type: string, cb: () => void) => {
      if (listener === cb) listener = null;
    });
    const query = vi.fn((media: string) => ({
      media,
      get matches() {
        return matches;
      },
      addEventListener,
      removeEventListener,
    }));

    vi.stubGlobal('matchMedia', query);
    try {
      const { result, unmount } = renderHook(() => usePhoneScreen());
      expect(query).toHaveBeenCalledWith('(max-width: 639px)');
      expect(result.current).toBe(true);
      expect(addEventListener).toHaveBeenCalledTimes(1);
      const registered = addEventListener.mock.calls[0]?.[1];

      matches = false;
      act(() => {
        listener?.();
      });
      expect(result.current).toBe(false);

      unmount();
      expect(removeEventListener).toHaveBeenCalledWith('change', registered);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('returns false without throwing when window.matchMedia is unavailable', () => {
    vi.stubGlobal('matchMedia', undefined);
    try {
      const { result, unmount } = renderHook(() => usePhoneScreen());
      expect(result.current).toBe(false);
      expect(() => unmount()).not.toThrow();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('returns false during server-side rendering via getServerSnapshot', () => {
    const query = vi.fn((media: string) => ({
      media,
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    vi.stubGlobal('matchMedia', query);
    try {
      const Probe = () => createElement('span', null, String(usePhoneScreen()));
      expect(renderToString(createElement(Probe))).toContain('false');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
