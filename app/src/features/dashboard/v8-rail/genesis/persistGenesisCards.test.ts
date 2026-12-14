import { describe, expect, it, vi } from 'vitest';
import type { ArrangedCardLayout, WorkspaceCardDraft, WorkspaceWorkflowPlacement } from '@api';
import { createLocalCardLayoutStore } from '@features/widgets';
import type { EditableCard } from './genesisTypes';
import {
  genesisCardLayoutScope,
  persistGenesisCards,
  planGenesisCards,
  type GenesisLayoutApi,
} from './persistGenesisCards';

const NONPROFIT = 'np-housing';
const PAGE = '6f1c2a4e-1b2c-4d3e-8f90-123456789abc';
const CUSTOM_ID = 'custom:programs:housing-placements';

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

const VIEW_CARD: EditableCard = {
  key: 'card-view',
  title: 'Placements by month',
  reason: 'A chart.',
  source: { kind: 'record', page: 'programs', fromLabel: 'Case Management' },
  spec: { kind: 'view', dataset: 'programs', mark: 'bar' } as EditableCard['spec'],
  checked: true,
  origin: 'phil',
};

const LIST_CARD: EditableCard = {
  key: 'card-list',
  title: 'Landlord list',
  reason: 'A list.',
  source: { kind: 'new_list', listName: 'Landlords' },
  spec: { kind: 'list', listName: 'Landlords', mark: 'table' } as EditableCard['spec'],
  checked: true,
  origin: 'user',
};

function placement(key: string, position: number): WorkspaceWorkflowPlacement {
  return { key, position } as unknown as WorkspaceWorkflowPlacement;
}

function arrangeApi(written = true, savedKeys?: readonly string[]) {
  const arrange = vi.fn(
    async (
      _nonprofitId: string,
      _tab: string,
      _pageId: string | null,
      cards: readonly WorkspaceCardDraft[],
    ) => {
      const keys = savedKeys ?? cards.map((card) => card.key);
      const data: ArrangedCardLayout = {
        arranged: true,
        placements: keys.map((key, index) => placement(key, index)),
        removed: [],
        removedCapped: false,
        written,
      };
      return { data, error: null };
    },
  );
  return { arrange } as unknown as GenesisLayoutApi & { arrange: typeof arrange };
}

function memoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => [...map.keys()][index] ?? null,
    removeItem: (key: string) => void map.delete(key),
    setItem: (key: string, value: string) => void map.set(key, value),
  };
}

function deviceStore() {
  const storage = memoryStorage();
  return createLocalCardLayoutStore(() => storage);
}

describe('planGenesisCards', () => {
  it('keeps only checked registry cards, in order, and reports the rest as skipped', () => {
    const plan = planGenesisCards([
      registryCard('households-searching'),
      registryCard('unit-inspections', false),
      VIEW_CARD,
      registryCard('landlords-to-call'),
      LIST_CARD,
      registryCard('households-searching'),
      registryCard('not-a-real-card'),
    ]);

    expect(plan.drafts).toEqual([{ key: 'households-searching' }, { key: 'landlords-to-call' }]);
    expect(plan.skipped).toEqual([
      { key: 'card-view', title: 'Placements by month', reason: 'view_card' },
      { key: 'card-list', title: 'Landlord list', reason: 'list_card' },
      { key: 'card-households-searching', title: 'Card households-searching', reason: 'duplicate' },
      { key: 'card-not-a-real-card', title: 'Card not-a-real-card', reason: 'unknown_card' },
    ]);
  });
});

describe('persistGenesisCards', () => {
  it('saves exactly the confirmed registry cards as the new page layout', async () => {
    const layoutApi = arrangeApi();

    const result = await persistGenesisCards({
      nonprofitId: NONPROFIT,
      pageId: PAGE,
      customWorkspaceId: CUSTOM_ID,
      cards: [
        registryCard('households-searching'),
        registryCard('placements-vs-contract'),
        registryCard('unit-inspections', false),
        VIEW_CARD,
      ],
      layoutApi,
      localStore: deviceStore(),
    });

    expect(layoutApi.arrange).toHaveBeenCalledTimes(1);
    expect(layoutApi.arrange).toHaveBeenCalledWith('np-housing', 'programs', PAGE, [
      { key: 'households-searching' },
      { key: 'placements-vs-contract' },
    ]);
    expect(result).toEqual({
      status: 'saved',
      savedKeys: ['households-searching', 'placements-vs-contract'],
      skipped: [{ key: 'card-view', title: 'Placements by month', reason: 'view_card' }],
      error: null,
    });
  });

  it('writes the device shadow first so the page starter seed uses the confirmed cards', async () => {
    const layoutApi = arrangeApi();
    const localStore = deviceStore();

    await persistGenesisCards({
      nonprofitId: NONPROFIT,
      pageId: PAGE,
      customWorkspaceId: CUSTOM_ID,
      cards: [registryCard('landlords-to-call'), registryCard('households-searching')],
      layoutApi,
      localStore,
    });

    const rows = localStore.peek?.(genesisCardLayoutScope(NONPROFIT, CUSTOM_ID));
    expect(rows?.map((row) => [row.key, row.order, row.removed])).toEqual([
      ['landlords-to-call', 0, false],
      ['households-searching', 1, false],
    ]);
  });

  it('reports the layout that stands when the page was already arranged', async () => {
    const layoutApi = arrangeApi(false, ['enrolled']);

    const result = await persistGenesisCards({
      nonprofitId: NONPROFIT,
      pageId: PAGE,
      customWorkspaceId: null,
      cards: [registryCard('households-searching')],
      layoutApi,
    });

    expect(result.status).toBe('already_arranged');
    expect(result.savedKeys).toEqual(['enrolled']);
  });

  it('writes nothing when no registry card was kept', async () => {
    const layoutApi = arrangeApi();

    const result = await persistGenesisCards({
      nonprofitId: NONPROFIT,
      pageId: PAGE,
      customWorkspaceId: CUSTOM_ID,
      cards: [registryCard('households-searching', false), VIEW_CARD],
      layoutApi,
      localStore: deviceStore(),
    });

    expect(layoutApi.arrange).not.toHaveBeenCalled();
    expect(result.status).toBe('nothing_to_save');
    expect(result.savedKeys).toEqual([]);
  });

  it('returns the failure message when the save is refused', async () => {
    const arrange = vi.fn(async () => ({
      data: null,
      error: new Error('The page layout could not be saved.'),
    }));
    const layoutApi = { arrange } as unknown as GenesisLayoutApi;

    const result = await persistGenesisCards({
      nonprofitId: NONPROFIT,
      pageId: PAGE,
      customWorkspaceId: null,
      cards: [registryCard('households-searching')],
      layoutApi,
    });

    expect(result).toMatchObject({
      status: 'failed',
      savedKeys: [],
      error: 'The page layout could not be saved.',
    });
  });
});
