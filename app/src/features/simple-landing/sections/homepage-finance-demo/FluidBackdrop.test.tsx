import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import FluidBackdrop from './FluidBackdrop';

function matchMediaReturns(matches: boolean) {
  window.matchMedia = ((query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FluidBackdrop', () => {
  it('is decoration: a canvas hidden from assistive tech, harmless without a 2D context', () => {
    // jsdom has no canvas backend, so getContext returns null; the backdrop
    // must simply do nothing rather than throw at the section's expense.
    matchMediaReturns(false);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const { container } = render(<FluidBackdrop />);
    const canvas = container.querySelector('canvas');
    expect(canvas).not.toBeNull();
    expect(canvas).toHaveAttribute('aria-hidden', 'true');
    expect(raf).not.toHaveBeenCalled();
  });

  it('paints one still frame and never schedules a loop under reduced motion', () => {
    matchMediaReturns(true);
    const raf = vi.spyOn(window, 'requestAnimationFrame');
    const fillRect = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect,
      createRadialGradient: () => ({ addColorStop: () => {} }),
      globalCompositeOperation: 'source-over',
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);
    render(<FluidBackdrop />);
    expect(fillRect).toHaveBeenCalled();
    expect(raf).not.toHaveBeenCalled();
  });

  it('blurs inside the canvas and drops the element filter when the context can', () => {
    // The CSS blur on the element is the fallback: when the 2D context can
    // blur its own pixels the compositor must not re-filter a full-screen
    // layer every frame, so the element-level filter is cleared at mount.
    matchMediaReturns(true);
    const ctx = {
      fillRect: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      globalCompositeOperation: 'source-over',
      fillStyle: '',
      filter: 'none',
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(ctx);
    const { container } = render(<FluidBackdrop />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.style.filter).toBe('none');
    expect(ctx.filter).toMatch(/blur\(7px\)/);
  });

  it('keeps the element filter as the fallback when the context cannot blur', () => {
    matchMediaReturns(true);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      globalCompositeOperation: 'source-over',
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);
    const { container } = render(<FluidBackdrop />);
    const canvas = container.querySelector('canvas') as HTMLCanvasElement;
    expect(canvas.style.filter).toBe('');
  });

  it('runs the loop when motion is allowed and a context exists', () => {
    matchMediaReturns(false);
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      fillRect: () => {},
      createRadialGradient: () => ({ addColorStop: () => {} }),
      globalCompositeOperation: 'source-over',
      fillStyle: '',
    } as unknown as CanvasRenderingContext2D);
    const { unmount } = render(<FluidBackdrop />);
    expect(raf).toHaveBeenCalled();
    unmount();
  });
});
