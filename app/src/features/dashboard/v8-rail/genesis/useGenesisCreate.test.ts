import { renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { ArrangedCardLayout, WorkspaceCardDraft, WorkspaceWorkflowPlacement } from '@api';
import { createLocalCardLayoutStore } from '@features/widgets';
import type { RailCustomWorkspace } from '../../railToolkitLayout';
import type { EditableCard, GenesisCreateInput } from './genesisTypes';
import type { GenesisLayoutApi } from './persistGenesisCards';
import { useGenesisCreate } from './useGenesisCreate';

const PAGE = '6f1c2a4e-1b2c-4d3e-8f90-123456789abc';

function registryCard(key: string, checked = true): EditableCard {
  return {
    key: `card-${key}`,
    title: `Card ${key}`,
    reason: 'Shows the work.',
    source: { kind: 'new_list', listName: 'Households' },
    spec: { kind: 'registry', key },
    checked,
    origin: 'phil',
  };
}

function pendingCreate() {
  const ready: { fire?: (pageId: string) => void } = {};
  const createWorkspace = vi.fn(
    (
      label: string,
      appearance: { iconId: string; colorId: string },
      onPageReady?: (pageId: string) => void,
    ): RailCustomWorkspace => {
      ready.fire = onPageReady;
      return {
        id: 'custom:programs:housing-placements',
        label,
        baseWorkspace: 'programs',
        group: 'primary',
        iconId: appearance.iconId,
        colorId: appearance.colorId,
      };
    },
  );
  return { createWorkspace, ready };
}

function arrangeApi() {
  const arrange = vi.fn(
    async (
      _nonprofitId: string,
      _tab: string,
      _pageId: string | null,
      cards: readonly WorkspaceCardDraft[],
    ) => {
      const data: ArrangedCardLayout = {
        arranged: true,
        placements: cards.map(
          (card, position) =>
            ({ key: card.key, position }) as unknown as WorkspaceWorkflowPlacement,
        ),
        removed: [],
        removedCapped: false,
        written: true,
      };
      return { data, error: null };
    },
  );
  return { arrange } as unknown as GenesisLayoutApi & { arrange: typeof arrange };
}

function genesisInput(cards: readonly EditableCard[]): GenesisCreateInput {
  return {
    name: 'Housing Placements',
    iconId: 'housing',
    colorId: 'cyan',
    payload: {
      cards,
      columns: [],
      sheetFileName: null,
      provenance: {
        provider: 'anthropic',
        modelId: 'test-model',
        promptSha256: 'a'.repeat(64),
        proposedAt: '2026-12-09T00:00:00.000Z',
      },
      editedFields: [],
    },
  };
}

describe('useGenesisCreate', () => {
  it('closes the popover only after createWorkspace invokes onPageReady', () => {
    let pendingReady: ((pageId: string) => void) | undefined;
    const createWorkspace = vi.fn(
      (
        label: string,
        appearance: { iconId: string; colorId: string },
        onPageReady?: (pageId: string) => void,
      ): RailCustomWorkspace => {
        pendingReady = onPageReady;
        return {
          id: 'custom:programs:housing-placements',
          label,
          baseWorkspace: 'programs',
          group: 'primary',
          iconId: appearance.iconId,
          colorId: appearance.colorId,
        };
      },
    );
    const closeAll = vi.fn();
    const onPageReady = vi.fn();

    const { result } = renderHook(() =>
      useGenesisCreate({ createWorkspace, closeAll, onPageReady }),
    );

    result.current({ name: '  Housing Placements  ', iconId: 'housing', colorId: 'cyan' });

    expect(createWorkspace).toHaveBeenCalledWith(
      'Housing Placements',
      { iconId: 'housing', colorId: 'cyan' },
      expect.any(Function),
    );
    expect(closeAll).not.toHaveBeenCalled();

    pendingReady?.('page-123');
    expect(onPageReady).toHaveBeenCalledWith('page-123', {
      name: '  Housing Placements  ',
      iconId: 'housing',
      colorId: 'cyan',
    });
    expect(closeAll).toHaveBeenCalledTimes(1);
  });

  it('ignores blank names without calling createWorkspace or closeAll', () => {
    const createWorkspace = vi.fn();
    const closeAll = vi.fn();
    const { result } = renderHook(() => useGenesisCreate({ createWorkspace, closeAll }));

    result.current({ name: '   ', iconId: 'cases', colorId: 'cases' });
    expect(createWorkspace).not.toHaveBeenCalled();
    expect(closeAll).not.toHaveBeenCalled();
  });

  it('persists exactly the cards the person confirmed once the page id comes back', async () => {
    const { createWorkspace, ready } = pendingCreate();
    const layoutApi = arrangeApi();
    const onCardsPersisted = vi.fn();
    const closeAll = vi.fn();
    const storage = new Map<string, string>();
    const localStore = createLocalCardLayoutStore(
      () =>
        ({
          getItem: (key: string) => storage.get(key) ?? null,
          setItem: (key: string, value: string) => void storage.set(key, value),
        }) as unknown as Storage,
    );
    const { result } = renderHook(() =>
      useGenesisCreate({
        createWorkspace,
        closeAll,
        nonprofitId: 'np-housing',
        layoutApi,
        localStore,
        onCardsPersisted,
      }),
    );

    result.current(
      genesisInput([
        registryCard('households-searching'),
        registryCard('unit-inspections', false),
        registryCard('landlords-to-call'),
      ]),
    );
    expect(layoutApi.arrange).not.toHaveBeenCalled();

    ready.fire?.(PAGE);

    await waitFor(() => expect(onCardsPersisted).toHaveBeenCalledTimes(1));
    expect(layoutApi.arrange).toHaveBeenCalledWith('np-housing', 'programs', PAGE, [
      { key: 'households-searching' },
      { key: 'landlords-to-call' },
    ]);
    expect(onCardsPersisted).toHaveBeenCalledWith(
      PAGE,
      expect.objectContaining({
        status: 'saved',
        savedKeys: ['households-searching', 'landlords-to-call'],
      }),
    );
    expect(closeAll).toHaveBeenCalledTimes(1);
  });

  it('saves no cards without a nonprofit or a proposal', async () => {
    const layoutApi = arrangeApi();

    const noOrg = pendingCreate();
    const withoutOrg = renderHook(() =>
      useGenesisCreate({
        createWorkspace: noOrg.createWorkspace,
        closeAll: vi.fn(),
        nonprofitId: null,
        layoutApi,
      }),
    );
    withoutOrg.result.current(genesisInput([registryCard('households-searching')]));
    noOrg.ready.fire?.(PAGE);

    const noPayload = pendingCreate();
    const withoutPayload = renderHook(() =>
      useGenesisCreate({
        createWorkspace: noPayload.createWorkspace,
        closeAll: vi.fn(),
        nonprofitId: 'np-housing',
        layoutApi,
      }),
    );
    withoutPayload.result.current({ name: 'Pantry', iconId: 'pantry', colorId: 'amber' });
    noPayload.ready.fire?.(PAGE);

    await Promise.resolve();
    expect(layoutApi.arrange).not.toHaveBeenCalled();
  });
});
