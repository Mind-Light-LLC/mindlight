import { Store } from 'lucide-react';
import type { SettingsNavGroup, SettingsNavItem } from './settingsNavModel';

export const WORKSPACE_STORE_NAV_ITEM: SettingsNavItem = {
  panel: 'workspace-store',
  label: 'Workspace Store',
  icon: Store,
  adminOnly: true,
};

/**
 * Inserts the flag-gated Workspace Store item into the Workspace nav group
 * right before Help (`support`) when enabled. Returns the input array unchanged
 * when disabled so static `SETTINGS_NAV_GROUPS` callers keep identical output.
 */
export function withWorkspaceStoreNav(
  groups: readonly SettingsNavGroup[],
  enabled: boolean,
): readonly SettingsNavGroup[] {
  if (!enabled) return groups;

  return groups.map((group) => {
    if (group.label !== 'Workspace') return group;
    if (group.items.some((item) => item.panel === WORKSPACE_STORE_NAV_ITEM.panel)) {
      return group;
    }

    const supportIndex = group.items.findIndex((item) => item.panel === 'support');
    const nextItems =
      supportIndex === -1
        ? [...group.items, WORKSPACE_STORE_NAV_ITEM]
        : [
            ...group.items.slice(0, supportIndex),
            WORKSPACE_STORE_NAV_ITEM,
            ...group.items.slice(supportIndex),
          ];

    return { ...group, items: nextItems };
  });
}
