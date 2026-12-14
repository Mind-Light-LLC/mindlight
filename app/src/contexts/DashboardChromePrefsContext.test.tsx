import React, { type ReactNode } from 'react';
import { beforeEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import {
  DashboardChromePrefsProvider,
  useDashboardChromePrefs,
  usePhilMainColumnMaxPx,
} from './DashboardChromePrefsContext';

const wrapper = ({ children }: { children: ReactNode }) => (
  <DashboardChromePrefsProvider>{children}</DashboardChromePrefsProvider>
);

describe('DashboardChromePrefsContext Phil column width', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('defaults to the 720px reading column with empty localStorage', () => {
    const { result } = renderHook(() => usePhilMainColumnMaxPx(), { wrapper });
    expect(result.current).toBe(720);
  });

  it('falls back to 720px outside the provider', () => {
    const { result } = renderHook(() => usePhilMainColumnMaxPx());
    expect(result.current).toBe(720);
  });

  it('cycles 720 to 820 to 960 and wraps back to 720', () => {
    const { result } = renderHook(
      () => ({
        width: usePhilMainColumnMaxPx(),
        prefs: useDashboardChromePrefs(),
      }),
      { wrapper },
    );
    expect(result.current.width).toBe(720);
    act(() => result.current.prefs?.cyclePhilChatColumnWidth());
    expect(result.current.width).toBe(820);
    act(() => result.current.prefs?.cyclePhilChatColumnWidth());
    expect(result.current.width).toBe(960);
    act(() => result.current.prefs?.cyclePhilChatColumnWidth());
    expect(result.current.width).toBe(720);
  });

  it('respects a stored column preset until the user cycles', () => {
    window.localStorage.setItem('mindlight_phil_chat_column_preset', '2');
    const { result } = renderHook(() => usePhilMainColumnMaxPx(), { wrapper });
    expect(result.current).toBe(960);
  });

  it('persists the preset index when cycling', () => {
    const { result } = renderHook(() => useDashboardChromePrefs(), { wrapper });
    act(() => result.current?.cyclePhilChatColumnWidth());
    expect(window.localStorage.getItem('mindlight_phil_chat_column_preset')).toBe('1');
  });
});
