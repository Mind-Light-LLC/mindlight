import { useCallback, useEffect, useRef, useState } from 'react';
import { DEFAULT_DASHBOARD_TAB } from '@lib/dashboardTabs';

const SETTINGS_TAB = 'settings';
const SETTINGS_PREFIX = `${SETTINGS_TAB}:`;

/**
 * The panel a tab id asks Settings to open on.
 *
 * `undefined` means the id is not a Settings address at all; `null` means the
 * bare `settings` tab (the Settings home); a string is the `<panel>` of
 * `settings:<panel>`.
 */
export function settingsPanelFromTab(tab: unknown): string | null | undefined {
  if (typeof tab !== 'string') return undefined;
  if (tab === SETTINGS_TAB) return null;
  if (!tab.startsWith(SETTINGS_PREFIX)) return undefined;
  const panel = tab.slice(SETTINGS_PREFIX.length).trim();
  return panel.length > 0 ? panel : null;
}

export interface SettingsDialogState {
  open: boolean;
  /** The panel to open on; null is the Settings home. */
  panel: string | null;
  /** Bumped on every open, so each open starts fresh on the panel it named. */
  seq: number;
  close: () => void;
}

type TabSetter = (tab: string) => void;

interface SettingsDialogRoute {
  /** The tab the workspace renders. Never a Settings address. */
  workspaceTab: string;
  /** Use everywhere the shell hands out a tab setter. */
  setWorkspaceTab: TabSetter;
  settings: SettingsDialogState;
}

/**
 * Settings is a pop-up over the workspace, not a page (founder direction,
 * 2026-10-06). This is the one place that decides it.
 *
 * `settings` and `settings:<panel>` stay valid addresses, because Phil's
 * surface manifest, the account menu, bookmarks and every "open settings" link
 * already hold them. The route keeps the contract and changes what it means:
 *
 * - A setter call with a Settings address opens the dialog at that panel and
 *   leaves the page behind it where it is.
 * - Any other tab closes the dialog and moves the page. That is what makes a
 *   link inside Settings that jumps to another workspace (Reports, a rehomed
 *   panel) land on that workspace with nothing left floating over it.
 * - A stored Settings address (a `?tab=settings:billing` deep link, or the
 *   last tab of someone who used Settings as a page) opens the dialog once and
 *   is replaced by the workspace tab, so the page never renders Settings.
 *
 * The page behind is never a Settings address: `workspaceTab` is derived, not
 * redirected, so there is no frame where Settings paints as a page first.
 */
export function useSettingsDialogRoute(
  activeTab: string,
  setActiveTab: TabSetter,
): SettingsDialogRoute {
  const storedPanel = settingsPanelFromTab(activeTab);
  const lastWorkspaceTab = useRef(storedPanel === undefined ? activeTab : DEFAULT_DASHBOARD_TAB);
  const workspaceTab = storedPanel === undefined ? activeTab : lastWorkspaceTab.current;

  const [request, setRequest] = useState<{ open: boolean; panel: string | null; seq: number }>({
    open: false,
    panel: null,
    seq: 0,
  });

  useEffect(() => {
    if (storedPanel === undefined) {
      lastWorkspaceTab.current = activeTab;
      return;
    }
    setRequest((prev) => ({ open: true, panel: storedPanel, seq: prev.seq + 1 }));
    setActiveTab(lastWorkspaceTab.current);
  }, [activeTab, storedPanel, setActiveTab]);

  const setWorkspaceTab = useCallback<TabSetter>(
    (tab) => {
      const panel = settingsPanelFromTab(tab);
      if (panel !== undefined) {
        setRequest((prev) => ({ open: true, panel, seq: prev.seq + 1 }));
        return;
      }
      setRequest((prev) => (prev.open ? { ...prev, open: false } : prev));
      setActiveTab(tab);
    },
    [setActiveTab],
  );

  const close = useCallback(() => {
    setRequest((prev) => (prev.open ? { ...prev, open: false } : prev));
  }, []);

  return {
    workspaceTab,
    setWorkspaceTab,
    settings: { open: request.open, panel: request.panel, seq: request.seq, close },
  };
}
