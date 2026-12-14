import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type mapboxgl from 'mapbox-gl';
import { attachMapContainerResize, MAP_RESIZE_SETTLE_MS } from './mapContainerResize';

/**
 * A controllable ResizeObserver stub. jsdom has no layout, so the real observer
 * would never fire; this lets a test say "the box changed" explicitly.
 */
class FakeResizeObserver {
  static instances: FakeResizeObserver[] = [];
  observed: Element[] = [];
  disconnected = false;

  constructor(private readonly callback: ResizeObserverCallback) {
    FakeResizeObserver.instances.push(this);
  }

  observe(target: Element) {
    this.observed.push(target);
  }

  disconnect() {
    this.disconnected = true;
  }

  unobserve() {}

  /** Pretend the observed box changed. */
  fire() {
    this.callback([], this as unknown as ResizeObserver);
  }
}

/** A frame scheduler the test drains by hand. */
function makeScheduler() {
  const queued = new Map<number, () => void>();
  let next = 1;
  return {
    schedule: (cb: () => void) => {
      const id = next++;
      queued.set(id, cb);
      return id;
    },
    cancel: (id: number) => {
      queued.delete(id);
    },
    pending: () => queued.size,
    flush: () => {
      const callbacks = [...queued.values()];
      queued.clear();
      callbacks.forEach((cb) => cb());
    },
  };
}

/** A settle timer the test drives by hand, so no test waits on real time. */
function makeTimers() {
  const queued = new Map<number, { cb: () => void; ms: number }>();
  let next = 1;
  return {
    setTimer: (cb: () => void, ms: number) => {
      const id = next++;
      queued.set(id, { cb, ms });
      return id;
    },
    clearTimer: (id: number) => {
      queued.delete(id);
    },
    pending: () => queued.size,
    /** Delays handed to the most recent still-armed timer. */
    delays: () => [...queued.values()].map((entry) => entry.ms),
    fire: () => {
      const entries = [...queued.values()];
      queued.clear();
      entries.forEach((entry) => entry.cb());
    },
  };
}

function harness() {
  const container = document.createElement('div');
  const resize = vi.fn();
  const map = { resize } as unknown as mapboxgl.Map;
  const frames = makeScheduler();
  const timers = makeTimers();
  return { container, resize, map, frames, timers };
}

const originalRO = globalThis.ResizeObserver;

beforeEach(() => {
  FakeResizeObserver.instances = [];
  globalThis.ResizeObserver = FakeResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  globalThis.ResizeObserver = originalRO;
  vi.restoreAllMocks();
});

describe('attachMapContainerResize', () => {
  it('resizes the map when the container box changes, with no window event', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    expect(observer.observed).toEqual([container]);

    observer.fire();
    expect(resize).not.toHaveBeenCalled(); // waiting on the settle
    timers.fire();
    expect(resize).not.toHaveBeenCalled(); // then on the frame
    frames.flush();
    expect(resize).toHaveBeenCalledTimes(1);

    detach();
  });

  it('waits the settle window before touching the map', () => {
    const { container, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    FakeResizeObserver.instances[0].fire();
    expect(timers.delays()).toEqual([MAP_RESIZE_SETTLE_MS]);

    detach();
  });

  /*
   * The flicker regression. The dashboard rail animates its width over 340ms,
   * which drives one observer entry per frame through the map column. Resizing
   * on each one reallocates the WebGL buffer ~20 times and the globe strobes.
   */
  it('collapses an animated resize into a single map.resize', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    // ~20 frames of a 340ms transition, none of them settling.
    for (let i = 0; i < 20; i += 1) {
      observer.fire();
      expect(timers.pending()).toBe(1); // each entry replaces the last
      expect(resize).not.toHaveBeenCalled();
    }

    timers.fire();
    frames.flush();
    expect(resize).toHaveBeenCalledTimes(1);

    detach();
  });

  it('coalesces a burst of observer entries into one frame', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    observer.fire();
    observer.fire();
    observer.fire();
    expect(timers.pending()).toBe(1);

    timers.fire();
    expect(frames.pending()).toBe(1);

    frames.flush();
    expect(resize).toHaveBeenCalledTimes(1);

    detach();
  });

  it('resizes again for a size change that arrives after the settle', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    observer.fire();
    timers.fire();
    frames.flush();
    expect(resize).toHaveBeenCalledTimes(1);

    // Rail collapses again on pointer-out: a second settled change, a second resize.
    observer.fire();
    timers.fire();
    frames.flush();
    expect(resize).toHaveBeenCalledTimes(2);

    detach();
  });

  it('does not resize a map that no longer exists', () => {
    const { container, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => null, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    FakeResizeObserver.instances[0].fire();
    timers.fire();
    expect(() => frames.flush()).not.toThrow();

    detach();
  });

  it('disconnects and drops a pending settle on detach', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    observer.fire();
    detach();

    expect(observer.disconnected).toBe(true);
    expect(timers.pending()).toBe(0);
    timers.fire();
    frames.flush();
    expect(resize).not.toHaveBeenCalled();
  });

  it('disconnects and drops a pending frame on detach', () => {
    const { container, resize, map, frames, timers } = harness();

    const detach = attachMapContainerResize(container, () => map, {
      schedule: frames.schedule,
      cancel: frames.cancel,
      setTimer: timers.setTimer,
      clearTimer: timers.clearTimer,
    });

    const observer = FakeResizeObserver.instances[0];
    observer.fire();
    timers.fire(); // settled: a frame is now armed
    expect(frames.pending()).toBe(1);

    detach();
    expect(observer.disconnected).toBe(true);
    expect(frames.pending()).toBe(0);
    frames.flush();
    expect(resize).not.toHaveBeenCalled();
  });

  it('is a no-op where ResizeObserver is unavailable', () => {
    // @ts-expect-error deliberately removing the global for this case
    delete globalThis.ResizeObserver;
    const container = document.createElement('div');
    const resize = vi.fn();
    const map = { resize } as unknown as mapboxgl.Map;

    const detach = attachMapContainerResize(container, () => map);
    expect(() => detach()).not.toThrow();
    expect(resize).not.toHaveBeenCalled();
  });
});
