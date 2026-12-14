import { renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { useNoSwipeBack } from './useNoSwipeBack';

const wheel = (target: EventTarget, deltaX: number, deltaY = 0) => {
  const event = new WheelEvent('wheel', { deltaX, deltaY, bubbles: true, cancelable: true });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('useNoSwipeBack', () => {
  it('turns off horizontal overscroll while mounted and restores it after', () => {
    const { unmount } = renderHook(() => useNoSwipeBack());
    expect(document.documentElement.style.overscrollBehaviorX).toBe('none');
    expect(document.body.style.overscrollBehaviorX).toBe('none');

    unmount();
    expect(document.documentElement.style.overscrollBehaviorX).toBe('');
    expect(document.body.style.overscrollBehaviorX).toBe('');
  });

  it('cancels a sideways swipe nothing on the page can absorb', () => {
    renderHook(() => useNoSwipeBack());
    expect(wheel(document.body, -40)).toBe(true);
  });

  it('leaves vertical scrolling alone', () => {
    renderHook(() => useNoSwipeBack());
    expect(wheel(document.body, -5, 40)).toBe(false);
  });

  it('lets a sideways scroller inside the page keep its swipe', () => {
    renderHook(() => useNoSwipeBack());
    const strip = document.createElement('div');
    strip.style.overflowX = 'auto';
    Object.defineProperty(strip, 'scrollWidth', { value: 600 });
    Object.defineProperty(strip, 'clientWidth', { value: 200 });
    strip.scrollLeft = 100;
    document.body.appendChild(strip);

    expect(wheel(strip, -40)).toBe(false);
  });

  it('stops guarding once unmounted', () => {
    const { unmount } = renderHook(() => useNoSwipeBack());
    unmount();
    expect(wheel(document.body, -40)).toBe(false);
  });
});
