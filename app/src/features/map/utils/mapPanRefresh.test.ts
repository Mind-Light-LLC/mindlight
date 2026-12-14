import { describe, expect, it, vi } from 'vitest';
import { attachMapLayoutRefresh, attachMapPanRefresh } from './mapPanRefresh';

describe('attachMapPanRefresh', () => {
  it('calls onRefresh on moveend immediately', () => {
    const onRefresh = vi.fn();
    const handlers: Record<string, () => void> = {};
    const map = {
      on: (event: string, fn: () => void) => {
        handlers[event] = fn;
      },
      off: (event: string) => {
        delete handlers[event];
      },
    } as unknown as mapboxgl.Map;

    const detach = attachMapPanRefresh(map, onRefresh, 200);
    handlers.moveend?.();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    detach();
  });
});

describe('attachMapLayoutRefresh', () => {
  it('ignores in-progress move events and refreshes on moveend', () => {
    const onRefresh = vi.fn();
    const handlers: Record<string, () => void> = {};
    const map = {
      on: (event: string, fn: () => void) => {
        handlers[event] = fn;
      },
      off: (event: string) => {
        delete handlers[event];
      },
    } as unknown as mapboxgl.Map;

    const detach = attachMapLayoutRefresh(map, onRefresh);
    handlers.move?.();
    expect(onRefresh).not.toHaveBeenCalled();
    handlers.moveend?.();
    expect(onRefresh).toHaveBeenCalledTimes(1);
    detach();
  });
});
