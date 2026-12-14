/**
 * Referential-stability contract for the discovery map model.
 *
 * Consumers put `model` (and the setters hanging off it) straight into useEffect
 * dependency arrays. `DiscoveryMapShell`'s `?profile=` deep-link effect is the
 * dangerous one: its body calls `flyToCoords`, which mints a fresh `flyTo` key on
 * every call and therefore can never bail out of a state update. While this hook
 * returned a bare object literal, that effect re-fired on every render and pegged
 * the tab for as long as `?profile=` was in the URL — the /map freeze-on-open, and
 * the reason the profile sheet's close button looked dead.
 *
 * If these assertions fail, that loop is back.
 */
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { DiscoveryNonprofit } from '../types';
import { useDiscoveryMapModel } from './useDiscoveryMapModel';

vi.mock('../utils/geocoding', () => ({
  geocodePlace: vi.fn(async () => null),
}));

const ROWS: DiscoveryNonprofit[] = [
  { id: 'hq-1', name: 'Alpha', latitude: 34.05, longitude: -118.24 },
  { id: 'hq-2', name: 'Beta', latitude: 40.71, longitude: -74.0 },
] as DiscoveryNonprofit[];

describe('useDiscoveryMapModel referential stability', () => {
  it('returns the SAME model object when a re-render changed nothing', () => {
    const { result, rerender } = renderHook(({ rows }) => useDiscoveryMapModel(rows), {
      initialProps: { rows: ROWS },
    });

    const first = result.current;
    rerender({ rows: ROWS });
    rerender({ rows: ROWS });

    expect(result.current).toBe(first);
  });

  it('keeps every setter an effect can depend on referentially stable', () => {
    const { result, rerender } = renderHook(({ rows }) => useDiscoveryMapModel(rows), {
      initialProps: { rows: ROWS },
    });

    const before = result.current;
    // A real state change: the model object legitimately changes identity here,
    // but the setters inside it must not, or every consuming effect re-fires.
    act(() => {
      before.setSelectedId('hq-1');
    });
    act(() => {
      result.current.flyToCoords([-118.24, 34.05], 10.75);
    });
    rerender({ rows: ROWS });

    expect(result.current.setSelectedId).toBe(before.setSelectedId);
    expect(result.current.flyToCoords).toBe(before.flyToCoords);
    expect(result.current.setHoveredId).toBe(before.setHoveredId);
    expect(result.current.setDensityTier).toBe(before.setDensityTier);
    expect(result.current.updateFilter).toBe(before.updateFilter);
    expect(result.current.resetFilters).toBe(before.resetFilters);
    expect(result.current.setDiscoveryMode).toBe(before.setDiscoveryMode);
    expect(result.current.applyPrompt).toBe(before.applyPrompt);
  });

  it('mints a new flyTo key on every flyToCoords call, so callers must self-guard', () => {
    const { result } = renderHook(() => useDiscoveryMapModel(ROWS));

    act(() => {
      result.current.flyToCoords([-118.24, 34.05], 10.75);
    });
    const firstKey = result.current.flyTo?.key;

    act(() => {
      result.current.flyToCoords([-118.24, 34.05], 10.75);
    });

    // Identical arguments still produce a different key. This is by design (it is how
    // a repeat fly-to re-triggers the camera), which is exactly why an effect must
    // never call flyToCoords unconditionally with an unstable dependency.
    expect(result.current.flyTo?.key).not.toBe(firstKey);
  });
});
