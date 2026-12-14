import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { stakeholderWorkspacesApi, workspacePageApi } from '@api';
import { emptyRailToolkitConfig } from '../railToolkitLayout';
import {
  mergeRemotePagesIntoConfig,
  useSyncedCustomWorkspaces,
  type ToolkitSyncHandle,
} from './useSyncedCustomWorkspaces';

describe('mergeRemotePagesIntoConfig', () => {
  it('hydrates remote Supabase workspace_pages into customWorkspaces with iconId, colorId, and railGroup', () => {
    const base = emptyRailToolkitConfig();
    const merged = mergeRemotePagesIntoConfig(
      base,
      ['home', 'financials', 'grants', 'donors', 'programs'],
      ['campaigns'],
      [
        {
          id: 'page-uuid-1',
          nonprofitId: 'np-1',
          tab: 'programs',
          title: 'Case Management',
          position: 0,
          pinned: false,
          iconId: 'cases',
          colorId: 'cases',
          railGroup: 'primary',
          createdBy: 'u-1',
          archivedAt: null,
          createdAt: '2026-11-24T00:00:00Z',
          updatedAt: '2026-11-24T00:00:00Z',
        },
        {
          id: 'page-uuid-2',
          nonprofitId: 'np-1',
          tab: 'programs',
          title: 'Food Pantry',
          position: 1,
          pinned: false,
          iconId: 'pantry',
          colorId: 'emerald',
          railGroup: 'more',
          createdBy: 'u-2',
          archivedAt: null,
          createdAt: '2026-11-24T00:00:00Z',
          updatedAt: '2026-11-24T00:00:00Z',
        },
      ],
    );

    expect(merged.customWorkspaces).toEqual([
      {
        id: 'custom:programs:case-management',
        label: 'Case Management',
        baseWorkspace: 'programs',
        pageId: 'page-uuid-1',
        group: 'primary',
        iconId: 'cases',
        colorId: 'cases',
      },
      {
        id: 'custom:programs:food-pantry',
        label: 'Food Pantry',
        baseWorkspace: 'programs',
        pageId: 'page-uuid-2',
        group: 'more',
        iconId: 'pantry',
        colorId: 'emerald',
      },
    ]);
    expect(merged.primaryOrder).toContain('custom:programs:case-management');
    expect(merged.moreOrder).toContain('custom:programs:food-pantry');
  });
});

describe('useSyncedCustomWorkspaces createWorkspace onPageReady', () => {
  it('invokes onPageReady with the saved pageId after workspacePageApi.create succeeds', async () => {
    vi.spyOn(workspacePageApi, 'list').mockResolvedValue({ data: [], error: null });
    vi.spyOn(workspacePageApi, 'create').mockResolvedValue({
      data: {
        id: 'page-uuid-99',
        nonprofitId: 'np-1',
        tab: 'programs',
        title: 'Housing Placements',
        position: 0,
        pinned: false,
        iconId: 'housing',
        colorId: 'cyan',
        railGroup: 'primary',
        createdBy: 'u-1',
        archivedAt: null,
        createdAt: '2026-12-02T00:00:00Z',
        updatedAt: '2026-12-02T00:00:00Z',
      },
      error: null,
    });

    const createdWs = {
      id: 'custom:programs:housing-placements',
      label: 'Housing Placements',
      baseWorkspace: 'programs' as const,
      group: 'primary' as const,
      iconId: 'housing',
      colorId: 'cyan',
    };
    const toolkit: ToolkitSyncHandle = {
      config: emptyRailToolkitConfig(),
      primary: [],
      more: [],
      selectedCustomId: null,
      setSelectedCustomId: vi.fn(),
      addCustomWorkspace: vi.fn(() => createdWs),
      updateCustomWorkspace: vi.fn((_id, patch) => ({ ...createdWs, ...patch })),
      moveBetweenGroups: vi.fn(),
      removeCustomWorkspace: vi.fn(),
      replaceConfig: vi.fn(),
    };
    const onPageReady = vi.fn();

    const { result } = renderHook(() =>
      useSyncedCustomWorkspaces({
        orgId: 'np-1',
        rootTab: 'home',
        toolkit,
        onPublishLegacy: vi.fn(),
        setActiveTab: vi.fn(),
      }),
    );

    result.current.createWorkspace(
      'Housing Placements',
      { iconId: 'housing', colorId: 'cyan' },
      onPageReady,
    );

    await waitFor(() => {
      expect(onPageReady).toHaveBeenCalledWith('page-uuid-99');
    });
  });

  it('persists custom workspaces and CSV store rows via stakeholderWorkspacesApi when orgId is null and workspaceScopeId is present', async () => {
    const listSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'listCustomWorkspaces')
      .mockResolvedValue([]);
    const createSpy = vi
      .spyOn(stakeholderWorkspacesApi, 'createCustomWorkspace')
      .mockResolvedValue({
        id: 'sws-uuid-1',
        workspaceScopeId: 'prin-found-1',
        scopeKind: 'principal',
        slug: 'grantee-awards',
        label: 'Grantee Awards',
        iconName: 'grants',
        colorId: 'grants',
        sourceMode: 'csv',
        schemaColumns: [{ key: 'award_amount', label: 'Award Amount', type: 'currency' }],
        provenanceSummary: 'CSV upload: awards.csv',
        sortOrder: 0,
        createdBy: 'u-1',
        createdAt: '2026-12-05T00:00:00Z',
        updatedAt: '2026-12-05T00:00:00Z',
      });
    const importSpy = vi.spyOn(stakeholderWorkspacesApi, 'importCsvStoreRows').mockResolvedValue({
      insertedCount: 1,
      skippedRowCount: 0,
      truncated: false,
      columns: [{ key: 'award_amount', label: 'Award Amount', type: 'currency' }],
      provenanceTag: 'csv:awards.csv@2026-12-05T00:00:00Z',
    });

    const createdWs = {
      id: 'custom:programs:grantee-awards',
      label: 'Grantee Awards',
      baseWorkspace: 'programs' as const,
      group: 'primary' as const,
      iconId: 'grants',
      colorId: 'grants',
    };
    const toolkit: ToolkitSyncHandle = {
      config: emptyRailToolkitConfig(),
      primary: [],
      more: [],
      selectedCustomId: null,
      setSelectedCustomId: vi.fn(),
      addCustomWorkspace: vi.fn(() => createdWs),
      updateCustomWorkspace: vi.fn((_id, patch) => ({ ...createdWs, ...patch })),
      moveBetweenGroups: vi.fn(),
      removeCustomWorkspace: vi.fn(),
      replaceConfig: vi.fn(),
    };
    const onPageReady = vi.fn();

    const { result } = renderHook(() =>
      useSyncedCustomWorkspaces({
        orgId: null,
        workspaceScopeId: 'prin-found-1',
        scopeKind: 'principal',
        rootTab: 'home',
        toolkit,
        onPublishLegacy: vi.fn(),
        setActiveTab: vi.fn(),
      }),
    );

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalledWith('prin-found-1');
    });

    result.current.createWorkspace(
      'Grantee Awards',
      { iconId: 'grants', colorId: 'grants' },
      onPageReady,
      {
        sourceMode: 'csv',
        schemaColumns: [{ key: 'award_amount', label: 'Award Amount', type: 'currency' }],
        csvUpload: { fileName: 'awards.csv', csvText: 'Award Amount\n$50000\n' },
      },
    );

    await waitFor(() => {
      expect(createSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          workspaceScopeId: 'prin-found-1',
          scopeKind: 'principal',
          label: 'Grantee Awards',
          sourceMode: 'csv',
        }),
      );
      expect(importSpy).toHaveBeenCalledWith({
        workspace: { id: 'sws-uuid-1', workspaceScopeId: 'prin-found-1' },
        csvText: 'Award Amount\n$50000\n',
        fileName: 'awards.csv',
      });
      expect(onPageReady).toHaveBeenCalledWith('sws-uuid-1');
    });
  });

  it('re-fetches remote workspace_pages when mindlight:refresh-custom-workspaces fires', async () => {
    vi.clearAllMocks();
    const listSpy = vi
      .spyOn(workspacePageApi, 'list')
      .mockResolvedValueOnce({ data: [], error: null })
      .mockResolvedValue({
        data: [
          {
            id: 'page-phil-1',
            nonprofitId: 'org-refresh',
            tab: 'programs',
            title: 'Housing Navigation',
            position: 0,
            pinned: false,
            iconId: 'housing',
            colorId: 'programs',
            railGroup: 'primary',
            createdBy: 'u-1',
            archivedAt: null,
            createdAt: '2026-12-07T00:00:00Z',
            updatedAt: '2026-12-07T00:00:00Z',
          },
        ],
        error: null,
      });

    const replaceConfig = vi.fn();
    const toolkit = {
      config: {
        primaryIds: ['phil', 'finances', 'donors', 'programs'],
        moreIds: [],
        customWorkspaces: [],
      },
      primary: [{ id: 'phil' }, { id: 'finances' }, { id: 'donors' }, { id: 'programs' }],
      more: [],
      selectedCustomId: null,
      setSelectedCustomId: vi.fn(),
      addCustomWorkspace: vi.fn(),
      updateCustomWorkspace: vi.fn(),
      moveBetweenGroups: vi.fn(),
      removeCustomWorkspace: vi.fn(),
      replaceConfig,
    };

    renderHook(() =>
      useSyncedCustomWorkspaces({
        orgId: 'org-refresh',
        toolkit,
        onPublishLegacy: vi.fn(),
        setActiveTab: vi.fn(),
      }),
    );

    await waitFor(() => {
      expect(listSpy).toHaveBeenCalled();
    });
    const callsBeforeEvent = listSpy.mock.calls.length;

    window.dispatchEvent(new CustomEvent('mindlight:refresh-custom-workspaces'));

    await waitFor(() => {
      expect(listSpy.mock.calls.length).toBeGreaterThan(callsBeforeEvent);
      expect(replaceConfig).toHaveBeenCalledWith(
        expect.objectContaining({
          customWorkspaces: [
            expect.objectContaining({
              pageId: 'page-phil-1',
              label: 'Housing Navigation',
              iconId: 'housing',
              colorId: 'programs',
            }),
          ],
        }),
      );
    });
  });
});
