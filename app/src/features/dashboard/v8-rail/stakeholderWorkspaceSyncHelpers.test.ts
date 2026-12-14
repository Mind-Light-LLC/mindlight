import { describe, expect, it } from 'vitest';
import { emptyRailToolkitConfig } from '../railToolkitLayout';
import {
  mergeStakeholderWorkspacesIntoConfig,
  readOrgMissionSignal,
  readStoredActiveCustomId,
  strField,
} from './stakeholderWorkspaceSyncHelpers';
import {
  ACTIVE_CUSTOM_WS_META_KEY,
  CUSTOM_WS_META_EVENT,
  publishCustomWorkspaceMeta,
  type ActiveCustomWorkspaceMeta,
  type CustomWorkspaceCreateExtras,
} from './useSyncedCustomWorkspaces';

describe('stakeholderWorkspaceSyncHelpers', () => {
  it('extracts mission signals, publishes custom workspace metadata, and merges stakeholder workspaces', () => {
    expect(strField({ mission: '  Feed neighbors  ' }, 'mission')).toBe('Feed neighbors');
    expect(readOrgMissionSignal({ mission: 'Food access', tagline: 'Bay Area' })).toBe(
      'Food access Bay Area',
    );
    expect(readStoredActiveCustomId()).toBeNull();

    const sampleMeta: ActiveCustomWorkspaceMeta = {
      id: 'custom:1',
      label: 'Board Packet',
      baseWorkspace: 'home',
      pageId: 'ws-1',
      iconId: 'Layers',
      colorId: 'iris',
      orgKey: 'prin-1',
    };
    const extras: CustomWorkspaceCreateExtras = { sourceMode: 'describe' };
    expect(extras.sourceMode).toBe('describe');
    expect(CUSTOM_WS_META_EVENT).toBe('ml-custom-workspace-meta-changed');

    publishCustomWorkspaceMeta(sampleMeta);
    expect(window.localStorage.getItem(ACTIVE_CUSTOM_WS_META_KEY)).toContain('Board Packet');
    publishCustomWorkspaceMeta(null);

    const merged = mergeStakeholderWorkspacesIntoConfig(
      emptyRailToolkitConfig(),
      ['home'],
      [],
      [
        {
          id: 'ws-1',
          workspaceScopeId: 'prin-1',
          scopeKind: 'principal',
          slug: 'board-packet',
          label: 'Board Packet',
          iconName: 'Layers',
          colorId: 'iris',
          sourceMode: 'describe',
          schemaColumns: [],
          provenanceSummary: 'Workspace record',
          sortOrder: 0,
          createdBy: 'u-1',
          createdAt: '2026-12-06T00:00:00Z',
          updatedAt: '2026-12-06T00:00:00Z',
        },
      ],
    );
    expect(merged.customWorkspaces).toHaveLength(1);
    expect(merged.customWorkspaces[0].label).toBe('Board Packet');
  });
});
