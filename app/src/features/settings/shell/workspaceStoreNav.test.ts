import { describe, expect, it } from 'vitest';
import { SETTINGS_NAV_GROUPS } from './settingsNavModel';
import { WORKSPACE_STORE_NAV_ITEM, withWorkspaceStoreNav } from './workspaceStoreNav';

describe('withWorkspaceStoreNav', () => {
  it('returns the input array unchanged when disabled', () => {
    const result = withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, false);
    expect(result).toBe(SETTINGS_NAV_GROUPS);
    const wsGroup = result.find((g) => g.label === 'Workspace');
    expect(wsGroup?.items.map((item) => item.panel)).toEqual(['phil-ai', 'support']);
  });

  it('inserts admin-only Workspace Store before Help when enabled', () => {
    const result = withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, true);
    expect(result).not.toBe(SETTINGS_NAV_GROUPS);

    const wsGroup = result.find((g) => g.label === 'Workspace');
    expect(wsGroup?.items.map((item) => item.panel)).toEqual([
      'phil-ai',
      'workspace-store',
      'support',
    ]);
    expect(wsGroup?.items.map((item) => item.label)).toEqual(['Phil', 'Workspace Store', 'Help']);

    const storeItem = wsGroup?.items.find((item) => item.panel === 'workspace-store');
    expect(storeItem).toEqual(WORKSPACE_STORE_NAV_ITEM);
    expect(storeItem?.adminOnly).toBe(true);
  });

  it('does not duplicate Workspace Store if called twice', () => {
    const once = withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, true);
    const twice = withWorkspaceStoreNav(once, true);
    const wsGroup = twice.find((g) => g.label === 'Workspace');
    expect(wsGroup?.items.filter((item) => item.panel === 'workspace-store')).toHaveLength(1);
  });

  it('does not mutate SETTINGS_NAV_GROUPS', () => {
    withWorkspaceStoreNav(SETTINGS_NAV_GROUPS, true);
    const wsGroup = SETTINGS_NAV_GROUPS.find((g) => g.label === 'Workspace');
    expect(wsGroup?.items.map((item) => item.panel)).toEqual(['phil-ai', 'support']);
  });
});
