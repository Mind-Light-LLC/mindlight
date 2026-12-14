/**
 * @module features/settings/hooks/useSettingsNavCollapsed
 *
 * Persisted collapse state for the Settings left rail. Expanded shows the icon +
 * label; collapsed shows icons only (with hover tooltips) and gives the content
 * pane more width. Defaults to expanded. The choice is stored in localStorage so
 * it survives reloads.
 */
import { useCallback, useEffect, useState } from 'react';

/** localStorage key for the Settings rail collapse preference. */
export const SETTINGS_NAV_COLLAPSED_KEY = 'ml.settingsNavCollapsed';

function readInitial(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SETTINGS_NAV_COLLAPSED_KEY) === 'true';
  } catch {
    return false;
  }
}

export type UseSettingsNavCollapsed = {
  /** True when the rail is collapsed to icons only. */
  collapsed: boolean;
  /** Flip the collapsed state. */
  toggle: () => void;
};

/** Read + persist the Settings rail collapse preference (default expanded). */
export function useSettingsNavCollapsed(): UseSettingsNavCollapsed {
  const [collapsed, setCollapsed] = useState<boolean>(readInitial);

  useEffect(() => {
    try {
      window.localStorage.setItem(SETTINGS_NAV_COLLAPSED_KEY, collapsed ? 'true' : 'false');
    } catch {
      // Ignore storage failures (private mode, quota); state still works in-session.
    }
  }, [collapsed]);

  const toggle = useCallback(() => setCollapsed((prev) => !prev), []);

  return { collapsed, toggle };
}
