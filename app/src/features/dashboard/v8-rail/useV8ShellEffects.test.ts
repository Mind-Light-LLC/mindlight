import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const clearSubTab = vi.hoisted(() => vi.fn());
vi.mock('@lib/financialsPhilContextBridge', () => ({
  clearFinancialsPhilSubTab: clearSubTab,
}));
vi.mock('@lib/monitoring', () => ({ trackEvent: vi.fn() }));
vi.mock('@lib/devLayerViewportGuard', () => ({ installDevLayerViewportGuard: vi.fn() }));
vi.mock('@features/phil', () => ({
  getPhilUiActionTargetTab: (action: { tab?: string }) => action.tab ?? 'grants',
  PHIL_UI_ACTION_EVENT: 'phil-ui-action',
}));

import { DASHBOARD_PAGE_INSET } from '../v2/DashboardFrame';
import { computeV8SurfaceStyle, resolveOrgLocation, useV8ShellEffects } from './useV8ShellEffects';

describe('useV8ShellEffects', () => {
  beforeEach(() => {
    window.sessionStorage.clear();
  });

  it('computes full-bleed scroll or hidden surface styles for events, campaigns, verification, programs workspace, and team-chat', () => {
    expect(computeV8SurfaceStyle('programs:workspace:prog-1')).toEqual({
      overflowY: 'auto',
      padding: 0,
    });
    for (const tab of [
      'events',
      'events:calendar',
      'campaigns',
      'campaigns:overview',
      'verification',
      'verification:audit',
    ]) {
      expect(computeV8SurfaceStyle(tab)).toEqual({ overflowY: 'auto', padding: 0 });
    }
    for (const tab of ['team', 'team:directory', 'programs:workspace:123', 'overview']) {
      expect(computeV8SurfaceStyle(tab)).toEqual({ overflowY: 'auto', padding: 0 });
    }
    for (const tab of ['team-chat', 'team-chat:general', 'phil', 'phil:overview']) {
      expect(computeV8SurfaceStyle(tab)).toEqual({ overflowY: 'hidden', padding: 0 });
    }
    expect(computeV8SurfaceStyle('volunteers')).toEqual({
      overflowY: 'auto',
      padding: DASHBOARD_PAGE_INSET,
    });
  });

  it('resolves organization location across top-level, nested, and empty shapes', () => {
    expect(resolveOrgLocation(null)).toBeNull();
    expect(resolveOrgLocation({ city: 'Oakland', state: 'CA' })).toBe('Oakland, CA');
    expect(resolveOrgLocation({ location: { city: 'Fresno', state: 'CA' } })).toBe('Fresno, CA');
    expect(resolveOrgLocation({ location: 'Sacramento' })).toBe('Sacramento');
    expect(resolveOrgLocation({})).toBeNull();
  });

  it('leaves explicit card tabs intact when philManagePage loads true, redirects legacy discovery-map, and clears finance sub-tab bridge off finance', () => {
    clearSubTab.mockClear();
    const setActiveTab = vi.fn();
    const { rerender } = renderHook(
      ({ activeTab, philManagePage }: { activeTab: string; philManagePage: boolean }) =>
        useV8ShellEffects({
          activeTab,
          setActiveTab,
          isDemo: false,
          mlScene: 'morning',
          philManagePage,
        }),
      { initialProps: { activeTab: 'grants', philManagePage: false } },
    );

    rerender({ activeTab: 'grants', philManagePage: true });
    expect(setActiveTab).not.toHaveBeenCalled();
    expect(clearSubTab).toHaveBeenCalled();

    rerender({ activeTab: 'discovery-map', philManagePage: true });
    expect(setActiveTab).toHaveBeenCalledWith('home');
  });

  it('routes phil-ui-action events to their target workspace tab and restores prior data-ml-scene on unmount', () => {
    document.documentElement.setAttribute('data-ml-scene', 'morning');
    const setActiveTab = vi.fn();
    const { unmount } = renderHook(() =>
      useV8ShellEffects({
        activeTab: 'home',
        setActiveTab,
        isDemo: false,
        mlScene: 'evening',
      }),
    );

    act(() => {
      window.dispatchEvent(
        new CustomEvent('phil-ui-action', { detail: { action: { tab: 'donors:segments' } } }),
      );
    });

    expect(setActiveTab).toHaveBeenCalledWith('donors:segments');
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('evening');
    unmount();
    expect(document.documentElement.getAttribute('data-ml-scene')).toBe('morning');
    document.documentElement.removeAttribute('data-ml-scene');
  });

  it('defaults open-phil prompts to submitImmediately: true unless caller explicitly passes submitImmediately: false', () => {
    const setActiveTab = vi.fn();
    let islandOpenCount = 0;
    const onOpenIsland = () => {
      islandOpenCount += 1;
    };
    window.addEventListener('ml-open-phil-island', onOpenIsland);

    renderHook(() =>
      useV8ShellEffects({
        activeTab: 'donors',
        setActiveTab,
        isDemo: false,
        mlScene: 'morning',
      }),
    );

    // Omitted submitImmediately with a prompt -> defaults to true
    act(() => {
      window.dispatchEvent(
        new CustomEvent('open-phil', {
          detail: {
            prompt: 'Draft stewardship follow-up for Maria',
            modeKey: 'donors',
            sourceContext: { cardKey: 'lapsed' },
          },
        }),
      );
    });
    expect(JSON.parse(window.sessionStorage.getItem('mindlight_phil_handoff') ?? '{}')).toEqual({
      openLatest: false,
      modeKey: 'donors',
      prompt: 'Draft stewardship follow-up for Maria',
      sourceContext: { cardKey: 'lapsed' },
      submitImmediately: true,
    });
    expect(islandOpenCount).toBe(1);

    // Explicit submitImmediately: false (e.g. context menu prefill) -> stays false
    act(() => {
      window.dispatchEvent(
        new CustomEvent('open-phil', {
          detail: {
            prompt: 'Summarize what stands out on Cash on hand',
            submitImmediately: false,
          },
        }),
      );
    });
    expect(JSON.parse(window.sessionStorage.getItem('mindlight_phil_handoff') ?? '{}')).toEqual({
      openLatest: false,
      modeKey: null,
      prompt: 'Summarize what stands out on Cash on hand',
      sourceContext: null,
      submitImmediately: false,
    });
    expect(islandOpenCount).toBe(2);

    // Empty prompt -> openLatest: true, submitImmediately: false
    act(() => {
      window.dispatchEvent(new CustomEvent('open-phil', { detail: {} }));
    });
    expect(JSON.parse(window.sessionStorage.getItem('mindlight_phil_handoff') ?? '{}')).toEqual({
      openLatest: true,
      modeKey: null,
      prompt: null,
      sourceContext: null,
      submitImmediately: false,
    });
    expect(islandOpenCount).toBe(3);

    window.removeEventListener('ml-open-phil-island', onOpenIsland);
  });

  it('syncs fluid workspace and prominent 27-inch rail CSS tokens onto documentElement on resize', () => {
    const prevW = window.innerWidth;
    const prevH = window.innerHeight;
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 2560 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 1440 });

    try {
      const { unmount } = renderHook(() =>
        useV8ShellEffects({
          activeTab: 'home',
          setActiveTab: vi.fn(),
          isDemo: false,
          mlScene: 'morning',
        }),
      );
      expect(document.documentElement.style.getPropertyValue('--ws-scale')).toBe('1.24');
      expect(document.documentElement.style.getPropertyValue('--ws-rail-scale')).toBe('1.35');
      expect(document.documentElement.style.getPropertyValue('--ws-rail-w')).toBe('298px');
      unmount();
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, value: prevW });
      Object.defineProperty(window, 'innerHeight', { configurable: true, value: prevH });
    }
  });
});
