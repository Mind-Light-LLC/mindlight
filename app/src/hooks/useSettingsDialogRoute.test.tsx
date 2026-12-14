import { useState } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_DASHBOARD_TAB } from '@lib/dashboardTabs';
import { settingsPanelFromTab, useSettingsDialogRoute } from './useSettingsDialogRoute';

/**
 * The route owns one decision: a Settings address opens the pop-up and never
 * becomes the page. These pin each way an address reaches the shell.
 */
const writes: string[] = [];

function useRouteOver(initialTab: string) {
  const [stored, setStored] = useState(initialTab);
  const [setStoredTab] = useState(() => (tab: string) => {
    writes.push(tab);
    setStored(tab);
  });
  const route = useSettingsDialogRoute(stored, setStoredTab);
  return { stored, ...route };
}

beforeEach(() => {
  writes.length = 0;
});

describe('settingsPanelFromTab', () => {
  it('reads the panel out of a Settings address', () => {
    expect(settingsPanelFromTab('settings:billing')).toBe('billing');
    expect(settingsPanelFromTab('settings')).toBeNull();
    expect(settingsPanelFromTab('settings:')).toBeNull();
  });

  it('leaves every other tab alone', () => {
    expect(settingsPanelFromTab('donors')).toBeUndefined();
    expect(settingsPanelFromTab('settingsish')).toBeUndefined();
    expect(settingsPanelFromTab(undefined)).toBeUndefined();
  });
});

describe('useSettingsDialogRoute', () => {
  it('opens the dialog at the panel and keeps the page where it is', () => {
    const { result } = renderHook(() => useRouteOver('donors'));
    act(() => result.current.setWorkspaceTab('settings:billing'));

    expect(result.current.settings.open).toBe(true);
    expect(result.current.settings.panel).toBe('billing');
    expect(result.current.workspaceTab).toBe('donors');
    expect(result.current.stored).toBe('donors');
  });

  it('opens the Settings home for the bare address', () => {
    const { result } = renderHook(() => useRouteOver('grants'));
    act(() => result.current.setWorkspaceTab('settings'));

    expect(result.current.settings.open).toBe(true);
    expect(result.current.settings.panel).toBeNull();
  });

  it('starts every open fresh, so a second link to the same panel lands on it', () => {
    const { result } = renderHook(() => useRouteOver('donors'));
    act(() => result.current.setWorkspaceTab('settings:billing'));
    const first = result.current.settings.seq;
    act(() => result.current.settings.close());
    act(() => result.current.setWorkspaceTab('settings:billing'));

    expect(result.current.settings.seq).toBeGreaterThan(first);
  });

  it('closes the dialog and moves the page when a link jumps to another workspace', () => {
    const { result } = renderHook(() => useRouteOver('donors'));
    act(() => result.current.setWorkspaceTab('settings:reports'));
    act(() => result.current.setWorkspaceTab('financials:reports'));

    expect(result.current.settings.open).toBe(false);
    expect(result.current.workspaceTab).toBe('financials:reports');
    expect(writes).toEqual(['financials:reports']);
  });

  it('turns a stored deep link into the dialog over the default workspace', () => {
    const { result } = renderHook(() => useRouteOver('settings:security'));

    expect(result.current.settings.open).toBe(true);
    expect(result.current.settings.panel).toBe('security');
    expect(result.current.workspaceTab).toBe(DEFAULT_DASHBOARD_TAB);
    // The stored address is replaced, so a reload does not reopen it forever.
    expect(result.current.stored).toBe(DEFAULT_DASHBOARD_TAB);
  });

  it('never hands the page a Settings address, even for one render', () => {
    const seen: string[] = [];
    renderHook(() => {
      const route = useRouteOver('settings:billing');
      seen.push(route.workspaceTab);
      return route;
    });
    expect(seen.every((tab) => !tab.startsWith('settings'))).toBe(true);
  });

  it('close leaves the page alone', () => {
    const { result } = renderHook(() => useRouteOver('programs'));
    act(() => result.current.setWorkspaceTab('settings:team-permissions'));
    act(() => result.current.settings.close());

    expect(result.current.settings.open).toBe(false);
    expect(result.current.workspaceTab).toBe('programs');
    expect(writes).toEqual([]);
  });
});
