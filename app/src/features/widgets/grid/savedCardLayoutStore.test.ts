import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { workspaceCardLayoutApi } from '@api';
import type { WorkspaceCardLayout, WorkspaceWorkflowPlacement } from '@api';
import { createLocalCardLayoutStore } from './cardLayoutStore';
import type { CardLayoutStore } from './cardLayoutStore';
import type { SavedLayoutRow } from './gridTypes';
import {
  FALLBACK_NOTICE,
  createSavedCardLayoutStore,
  resetSavedCardLayoutCacheForTests,
  warmSavedCardLayout,
} from './savedCardLayoutStore';
import type { SavedLayoutApi } from './savedCardLayoutStore';

const scope = { orgKey: 'org-a', page: 'finances' } as const;
const ok = <T>(data: T) => Promise.resolve({ data, error: null });
const failed = <T>(message: string) =>
  Promise.resolve({ data: null as T | null, error: { message } });

function placement(
  key: string,
  position: number,
  overrides: Partial<WorkspaceWorkflowPlacement> = {},
): WorkspaceWorkflowPlacement {
  return {
    id: `id-${key}`,
    nonprofitId: 'org-a',
    tab: 'financials',
    pageId: null,
    key: key as WorkspaceWorkflowPlacement['key'],
    position,
    pinned: false,
    colSpan: null,
    rowSpan: null,
    createdBy: 'user-1',
    deletedAt: null,
    createdAt: '2026-11-10T00:00:00Z',
    updatedAt: '2026-11-10T00:00:00Z',
    ...overrides,
  };
}

const EMPTY: WorkspaceCardLayout = {
  arranged: false,
  placements: [],
  removed: [],
  removedCapped: false,
};
const ARRANGED: WorkspaceCardLayout = {
  arranged: true,
  placements: [
    placement('runway', 0, { colSpan: 2, rowSpan: 2 }),
    placement('waiting', 1),
    placement('bills', 2),
  ],
  removed: [placement('funds', 9, { deletedAt: '2026-11-10T01:00:00Z', colSpan: 1, rowSpan: 2 })],
  removedCapped: false,
};

/** A row as the page saves it: null spans mean the card's default size. */
const row = (key: string, order: number, more: Partial<SavedLayoutRow> = {}): SavedLayoutRow => ({
  key,
  order,
  colSpan: null,
  rowSpan: null,
  removed: false,
  ...more,
});

const memoryStorage = (entries: Map<string, string>) =>
  ({
    getItem: (key: string) => entries.get(key) ?? null,
    setItem: (key: string, value: string) => entries.set(key, value),
  }) as unknown as Storage;

let api: {
  layout: { load: ReturnType<typeof vi.fn>; arrange: ReturnType<typeof vi.fn> };
  placements: Record<'keep' | 'remove' | 'move' | 'resize', ReturnType<typeof vi.fn>>;
};
let device: CardLayoutStore;
let heard: string[];

const store = () => {
  const saved = createSavedCardLayoutStore({
    api: api as unknown as SavedLayoutApi,
    fallback: device,
  });
  saved.subscribe?.((notice) => heard.push(notice));
  return saved;
};
const calls = (name: keyof typeof api.placements) =>
  api.placements[name].mock.calls.map((call: unknown[]) => call.slice(3));

beforeEach(() => {
  heard = [];
  const entries = new Map<string, string>();
  device = createLocalCardLayoutStore(() => memoryStorage(entries));
  api = {
    layout: { load: vi.fn(() => ok(EMPTY)), arrange: vi.fn() },
    placements: {
      keep: vi.fn((_o: string, _t: string, _p: null, key: string) => ok(placement(key, 0))),
      remove: vi.fn((_o: string, _t: string, _p: null, id: string) => ok(placement(id, 0))),
      move: vi.fn((_o: string, _t: string, _p: null, id: string, position: number) =>
        ok(placement(id.replace('id-', ''), position)),
      ),
      resize: vi.fn((_o: string, _t: string, _p: null, id: string) => ok(placement(id, 0))),
    },
  };
});

describe('createSavedCardLayoutStore, reading', () => {
  it('reads an unarranged page as no rows, so the page shows its default layout', async () => {
    expect(await store().load(scope)).toEqual([]);
    expect(api.layout.load).toHaveBeenCalledWith('org-a', 'financials', null);
  });

  it('reads the saved cards in order with their sizes, then the removed ones', async () => {
    api.layout.load.mockImplementation(() => ok(ARRANGED));
    expect(await store().load({ orgKey: 'org-a', page: 'grants' })).toEqual([
      { key: 'runway', order: 0, colSpan: 2, rowSpan: 2, removed: false },
      { key: 'waiting', order: 1, colSpan: null, rowSpan: null, removed: false },
      { key: 'bills', order: 2, colSpan: null, rowSpan: null, removed: false },
      { key: 'funds', order: 3, colSpan: 1, rowSpan: 2, removed: true },
    ]);
    expect(api.layout.load).toHaveBeenCalledWith('org-a', 'grants', null);
  });

  it('uses the device store without a word when there is no organization', async () => {
    await device.save({ orgKey: null, page: 'finances' }, [row('runway', 0)]);
    expect(await store().load({ orgKey: '  ', page: 'finances' })).toEqual([row('runway', 0)]);
    expect(api.layout.load).not.toHaveBeenCalled();
    expect(heard).toEqual([]);
  });

  it.each([
    'events',
    'campaigns',
    'team',
    'team-chat',
    'cases',
    'verification',
    'auditing',
  ] as const)(
    'keeps the %s room on this device without a word, since the table cannot hold it',
    async (page) => {
      const saved = store();
      await saved.save({ orgKey: 'org-a', page }, [row('queue', 0)]);
      expect(await saved.load({ orgKey: 'org-a', page })).toEqual([row('queue', 0)]);
      expect(api.layout.load).not.toHaveBeenCalled();
      expect(api.placements.keep).not.toHaveBeenCalled();
      expect(heard).toEqual([]);
    },
  );
});

describe('createSavedCardLayoutStore, writing', () => {
  it('arranges an unarranged page with every card on it, in order, at its size', async () => {
    api.layout.arrange.mockImplementation(() => ok({ ...ARRANGED, written: true }));
    await store().save(scope, [
      row('waiting', 1),
      row('runway', 0, { colSpan: 2, rowSpan: 2 }),
      row('funds', 2, { removed: true }),
    ]);
    expect(api.layout.arrange).toHaveBeenCalledWith('org-a', 'financials', null, [
      { key: 'runway', colSpan: 2, rowSpan: 2 },
      { key: 'waiting', colSpan: null, rowSpan: null },
    ]);
    expect(calls('keep')).toEqual([]);
    expect(calls('move')).toEqual([]);
  });

  it('changes an arranged page one card at a time: keep, move, resize and remove', async () => {
    api.layout.load.mockImplementation(() => ok(ARRANGED));
    await store().save(scope, [
      row('waiting', 0),
      row('runway', 1, { colSpan: 4, rowSpan: 2 }),
      row('funds', 2, { colSpan: 1, rowSpan: 2 }),
      row('bills', 3, { removed: true }),
    ]);
    expect(api.layout.arrange).not.toHaveBeenCalled();
    expect(calls('move')).toEqual([
      ['id-waiting', 0],
      ['id-runway', 1],
      ['id-funds', 2],
    ]);
    expect(calls('resize')).toEqual([
      ['id-runway', { colSpan: 4, rowSpan: 2 }],
      ['id-funds', { colSpan: 1, rowSpan: 2 }],
    ]);
    expect(calls('keep')).toEqual([['funds']]);
    expect(calls('remove')).toEqual([['id-bills']]);
  });

  it('leaves a saved card the rows do not name as it is', async () => {
    api.layout.load.mockImplementation(() => ok(ARRANGED));
    await store().save(scope, [row('runway', 0, { colSpan: 2, rowSpan: 2 })]);
    expect(calls('keep')).toEqual([]);
    expect(calls('move')).toEqual([]);
    expect(calls('resize')).toEqual([]);
    expect(calls('remove')).toEqual([]);
  });

  it('goes on top of a layout a teammate arranged in the same moment', async () => {
    api.layout.arrange.mockImplementation(() => ok({ ...ARRANGED, written: false }));
    await store().save(scope, [row('runway', 0), row('waiting', 1)]);
    expect(calls('resize')).toEqual([['id-runway', { colSpan: null, rowSpan: null }]]);
  });
});

describe('createSavedCardLayoutStore, when the table cannot be used', () => {
  it('falls back to the device for the rest of the session and says so once', async () => {
    api.layout.load.mockImplementation(() => failed('The page layout could not be read.'));
    const saved = store();
    expect(await saved.load(scope)).toEqual([]);
    expect(heard).toEqual([FALLBACK_NOTICE]);

    await saved.save(scope, [row('runway', 0)]);
    expect(await saved.load(scope)).toEqual([row('runway', 0)]);
    expect(await device.load(scope)).toEqual([row('runway', 0)]);
    expect(api.layout.load).toHaveBeenCalledTimes(1);
    expect(api.layout.arrange).not.toHaveBeenCalled();
    expect(heard).toEqual([FALLBACK_NOTICE]);
  });

  it('keeps a save the table refused on the device, and repeats the notice to a late listener', async () => {
    api.layout.arrange.mockImplementation(() => failed('relation has no column col_span'));
    const saved = store();
    await saved.save(scope, [row('runway', 0), row('waiting', 1)]);
    expect(await device.load(scope)).toEqual([row('runway', 0), row('waiting', 1)]);
    expect(heard).toEqual([FALLBACK_NOTICE]);
    const late: string[] = [];
    saved.subscribe?.((notice) => late.push(notice));
    expect(late).toEqual([FALLBACK_NOTICE]);
  });

  it('is quiet while the table works', async () => {
    api.layout.arrange.mockImplementation(() => ok({ ...ARRANGED, written: true }));
    const saved = store();
    await saved.load(scope);
    await saved.save(scope, [row('runway', 0)]);
    expect(heard).toEqual([]);
    expect(await device.load(scope)).toEqual([]);
  });
});

afterEach(() => {
  resetSavedCardLayoutCacheForTests();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('createSavedCardLayoutStore, caching and deduplication', () => {
  it('shares cached rows across store instances on the same api and deduplicates in-flight loads', async () => {
    let resolveLoad!: (value: { data: WorkspaceCardLayout; error: null }) => void;
    api.layout.load.mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveLoad = resolve;
        }),
    );
    const first = store();
    const second = store();
    expect(first.peek?.(scope)).toBeNull();

    const p1 = first.load(scope);
    const p2 = second.load(scope);
    expect(api.layout.load).toHaveBeenCalledTimes(1);

    resolveLoad({ data: ARRANGED, error: null });
    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toEqual(r2);
    expect(first.peek?.(scope)).toEqual(r1);
    // A fresh store instance on a remounted tab hits the shared cache synchronously.
    expect(store().peek?.(scope)).toEqual(r1);
  });

  it('revalidates on subsequent load calls and updates peek when server rows change', async () => {
    api.layout.load.mockImplementationOnce(() => ok(EMPTY));
    const saved = store();
    expect(await saved.load(scope)).toEqual([]);
    expect(saved.peek?.(scope)).toEqual([]);

    api.layout.load.mockImplementationOnce(() => ok(ARRANGED));
    const updated = await saved.load(scope);
    expect(updated.map((item) => item.key)).toEqual(['runway', 'waiting', 'bills', 'funds']);
    expect(saved.peek?.(scope)).toEqual(updated);
  });

  it('updates peek optimistically on save, keeps untouched rows, and rolls back to fallback on failure', async () => {
    api.layout.load.mockImplementation(() => ok(ARRANGED));
    const saved = store();
    await saved.load(scope);

    let resolveWriteLoad!: (value: { data: WorkspaceCardLayout; error: null }) => void;
    api.layout.load.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveWriteLoad = resolve;
        }),
    );
    const pendingSave = saved.save(scope, [
      row('waiting', 0),
      row('runway', 1, { colSpan: 4, rowSpan: 2 }),
    ]);
    // Before the server call resolves, peek already reflects the optimistic arrangement and keeps `bills`.
    expect(saved.peek?.(scope)?.map((item) => [item.key, item.order, item.colSpan])).toEqual([
      ['waiting', 0, null],
      ['runway', 1, 4],
      ['bills', 2, null],
      ['funds', 3, 1],
    ]);
    resolveWriteLoad({ data: ARRANGED, error: null });
    await pendingSave;

    // Now test a save failure on a second store: optimistic cache on api is restored and fallback takes over.
    const failingApi = {
      layout: { load: vi.fn(() => ok(EMPTY)), arrange: vi.fn(() => failed('write failed')) },
      placements: api.placements,
    };
    const peerObserver = createSavedCardLayoutStore({
      api: failingApi as unknown as SavedLayoutApi,
      fallback: device,
    });
    const failingStore = createSavedCardLayoutStore({
      api: failingApi as unknown as SavedLayoutApi,
      fallback: device,
    });
    await failingStore.save(scope, [row('runway', 0)]);
    expect(peerObserver.peek?.(scope)).toBeNull();
    expect(failingStore.peek?.(scope)).toEqual([
      row('runway', 0, { colSpan: null, rowSpan: null }),
    ]);
  });

  it('keeps custom test api caches isolated and mirrors default api rows to shadow localStorage', async () => {
    const shadowEntries = new Map<string, string>();
    const stubStorage = {
      get length() {
        return shadowEntries.size;
      },
      key: (index: number) => [...shadowEntries.keys()][index] ?? null,
      getItem: (key: string) => shadowEntries.get(key) ?? null,
      setItem: (key: string, value: string) => {
        shadowEntries.set(key, value);
      },
      removeItem: (key: string) => {
        shadowEntries.delete(key);
      },
    } as unknown as Storage;
    vi.stubGlobal('window', { localStorage: stubStorage });

    // Custom api store never writes to shadow localStorage or leaks into default api store.
    api.layout.load.mockImplementation(() => ok(ARRANGED));
    await store().load(scope);
    expect(shadowEntries.size).toBe(0);

    const defaultLoadSpy = vi
      .spyOn(workspaceCardLayoutApi, 'load')
      .mockImplementation(() => ok(ARRANGED));
    expect(createSavedCardLayoutStore().peek?.(scope)).toBeNull();

    const warmed = await warmSavedCardLayout('org-a', 'finances');
    expect(warmed).toHaveLength(4);
    expect(defaultLoadSpy).toHaveBeenCalledTimes(1);
    expect(createSavedCardLayoutStore().peek?.(scope)).toEqual(warmed);
    expect(shadowEntries.get('ml_saved_card_layout_cache_v1:org-a:finances')).toBeTruthy();

    // Calling warmSavedCardLayout again in the same session reuses the in-memory cache.
    await warmSavedCardLayout('org-a', 'finances');
    expect(defaultLoadSpy).toHaveBeenCalledTimes(1);

    // Simulate a browser reload by seeding only shadow localStorage after resetting in-memory state.
    const serializedShadow = shadowEntries.get('ml_saved_card_layout_cache_v1:org-a:finances')!;
    resetSavedCardLayoutCacheForTests();
    expect(shadowEntries.size).toBe(0);
    shadowEntries.set('ml_saved_card_layout_cache_v1:org-a:finances', serializedShadow);

    const reloadedStore = createSavedCardLayoutStore();
    expect(reloadedStore.peek?.(scope)).toEqual(warmed);
  });
});
