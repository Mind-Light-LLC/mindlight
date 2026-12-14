import { describe, expect, it, vi } from 'vitest';
import { findViewportOverflows, installDevLayerViewportGuard } from './devLayerViewportGuard';

const VIEWPORT_W = 1440;
const VIEWPORT_H = 900;

function layer(
  position: string,
  rect: { left: number; top: number; width: number; height: number },
): HTMLDivElement {
  const el = document.createElement('div');
  el.style.position = position;
  el.getBoundingClientRect = () =>
    ({
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      right: rect.left + rect.width,
      bottom: rect.top + rect.height,
      x: rect.left,
      y: rect.top,
      toJSON: () => ({}),
    }) as DOMRect;
  document.body.appendChild(el);
  return el;
}

describe('findViewportOverflows', () => {
  it('flags an absolute layer whose right edge leaves the viewport', () => {
    const el = layer('absolute', { left: 1395, top: 60, width: 220, height: 300 });
    const found = findViewportOverflows(document, VIEWPORT_W, VIEWPORT_H);
    expect(found.map((f) => f.el)).toContain(el);
    expect(found.find((f) => f.el === el)?.problem).toMatch(/right edge/);
    el.remove();
  });

  it('flags a layer that starts left of or above the viewport', () => {
    const offLeft = layer('fixed', { left: -40, top: 60, width: 220, height: 300 });
    const offTop = layer('absolute', { left: 200, top: -30, width: 220, height: 300 });
    const found = findViewportOverflows(document, VIEWPORT_W, VIEWPORT_H);
    expect(found.find((f) => f.el === offLeft)?.problem).toMatch(/left edge/);
    expect(found.find((f) => f.el === offTop)?.problem).toMatch(/top edge/);
    offLeft.remove();
    offTop.remove();
  });

  it('leaves on-screen layers, static elements, and small layers alone', () => {
    const onScreen = layer('absolute', { left: 1180, top: 60, width: 220, height: 300 });
    const staticEl = layer('static', { left: 1395, top: 60, width: 220, height: 300 });
    const tiny = layer('absolute', { left: 1430, top: 60, width: 40, height: 40 });
    const belowFold = layer('absolute', { left: 200, top: 850, width: 220, height: 300 });
    const found = findViewportOverflows(document, VIEWPORT_W, VIEWPORT_H);
    expect(found.map((f) => f.el)).not.toContain(onScreen);
    expect(found.map((f) => f.el)).not.toContain(staticEl);
    expect(found.map((f) => f.el)).not.toContain(tiny);
    // Below-viewport is deliberate: pages scroll; only horizontal/top escapes are bugs.
    expect(found.map((f) => f.el)).not.toContain(belowFold);
    onScreen.remove();
    staticEl.remove();
    tiny.remove();
    belowFold.remove();
  });
});

describe('installDevLayerViewportGuard', () => {
  it('warns once on click-opened overflowing layers and safely no-ops after DOM teardown', () => {
    vi.useFakeTimers();
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      installDevLayerViewportGuard();
      installDevLayerViewportGuard(); // idempotent second call
      Object.defineProperty(window, 'innerWidth', { value: VIEWPORT_W, configurable: true });
      Object.defineProperty(window, 'innerHeight', { value: VIEWPORT_H, configurable: true });
      const el = layer('fixed', { left: 1395, top: 60, width: 220, height: 300 });

      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      vi.advanceTimersByTime(400);
      expect(warnSpy).toHaveBeenCalledTimes(1);

      // Duplicate warning for the same element is suppressed.
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      vi.advanceTimersByTime(400);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      el.remove();

      // Post-teardown timer safety (e.g. jsdom torn down before the 400ms timer fires).
      document.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      const savedDoc = globalThis.document;
      vi.stubGlobal('document', undefined);
      try {
        expect(() => vi.advanceTimersByTime(400)).not.toThrow();
      } finally {
        vi.stubGlobal('document', savedDoc);
      }
    } finally {
      warnSpy.mockRestore();
      vi.useRealTimers();
    }
  });
});
