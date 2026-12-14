import { useEffect } from 'react';

/** True when some element between `target` and the page can still scroll sideways. */
function canScrollSideways(target: EventTarget | null, deltaX: number): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== document.body && node !== document.documentElement) {
    const overflowX = window.getComputedStyle(node).overflowX;
    if ((overflowX === 'auto' || overflowX === 'scroll') && node.scrollWidth > node.clientWidth) {
      const atStart = node.scrollLeft <= 0;
      const atEnd = node.scrollLeft + node.clientWidth >= node.scrollWidth - 1;
      if ((deltaX < 0 && !atStart) || (deltaX > 0 && !atEnd)) return true;
    }
    node = node.parentElement;
  }
  return false;
}

/**
 * Keeps a sideways trackpad swipe on the map from turning into browser Back.
 * The homepage opens the map with a swipe right, the same direction macOS reads
 * as Back, so a second swipe used to throw the visitor straight home. Explicit
 * Back (the button, the keyboard shortcut) is untouched.
 *
 * Two layers: `overscroll-behavior-x: none` on the page, which Chrome, Edge and
 * Firefox honour for the history swipe, and a wheel guard that cancels any
 * horizontal wheel nothing on the page can absorb. Safari's swipe navigation is
 * handled by the browser itself and cannot be cancelled from a page.
 */
export function useNoSwipeBack(): void {
  useEffect(() => {
    const roots = [document.documentElement, document.body];
    const previous = roots.map((el) => el.style.overscrollBehaviorX);
    roots.forEach((el) => {
      el.style.overscrollBehaviorX = 'none';
    });

    const onWheel = (event: WheelEvent) => {
      if (event.defaultPrevented) return;
      if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
      if (canScrollSideways(event.target, event.deltaX)) return;
      event.preventDefault();
    };
    window.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      window.removeEventListener('wheel', onWheel);
      roots.forEach((el, i) => {
        el.style.overscrollBehaviorX = previous[i];
      });
    };
  }, []);
}
