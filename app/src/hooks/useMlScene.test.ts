import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { sceneForHour, setMlSceneMode, useMlScene, useMlSceneMode } from './useMlScene';

describe('useMlScene', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.resetModules();
  });

  it('always resolves to light (morning) mode even when evening or auto was persisted', async () => {
    window.localStorage.setItem('ml-scene-mode', 'evening');
    const mod = await import('./useMlScene');
    const { result: sceneResult } = renderHook(() => mod.useMlScene());
    const { result: modeResult } = renderHook(() => mod.useMlSceneMode());
    expect(sceneResult.current).toBe('morning');
    expect(modeResult.current[0]).toBe('morning');

    window.localStorage.setItem('ml-scene-mode', 'auto');
    const { result: autoSceneResult } = renderHook(() => mod.useMlScene());
    expect(autoSceneResult.current).toBe('morning');
  });

  it('clamps setMlSceneMode calls to morning while preserving listeners', () => {
    const { result: sceneResult } = renderHook(() => useMlScene());
    const { result: modeResult } = renderHook(() => useMlSceneMode());

    act(() => {
      setMlSceneMode('evening');
    });
    expect(sceneResult.current).toBe('morning');
    expect(modeResult.current[0]).toBe('morning');
    expect(window.localStorage.getItem('ml-scene-mode')).toBe('morning');

    act(() => {
      modeResult.current[1]('auto');
    });
    expect(sceneResult.current).toBe('morning');
    expect(modeResult.current[0]).toBe('morning');
    expect(window.localStorage.getItem('ml-scene-mode')).toBe('morning');
  });

  it('maps daytime vs evening hours in sceneForHour', () => {
    expect(sceneForHour(5)).toBe('morning');
    expect(sceneForHour(12)).toBe('morning');
    expect(sceneForHour(16)).toBe('morning');
    expect(sceneForHour(17)).toBe('evening');
    expect(sceneForHour(23)).toBe('evening');
    expect(sceneForHour(4)).toBe('evening');
  });
});
