import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  cardLayoutStorageKey,
  createLocalCardLayoutStore,
  parseSavedLayoutRows,
} from './cardLayoutStore';
import type { CardLayoutScope } from './cardLayoutStore';
import type { SavedLayoutRow } from './gridTypes';

const row = (
  key: string,
  order: number,
  overrides: Partial<SavedLayoutRow> = {},
): SavedLayoutRow => ({ key, order, colSpan: 1, rowSpan: 1, removed: false, ...overrides });

const FINANCES: CardLayoutScope = { orgKey: 'org-123', page: 'finances' };
const ARRANGED = [
  row('runway', 0, { colSpan: 2, rowSpan: 2 }),
  row('waiting', 1),
  row('finances.budgets', 2, { colSpan: null, rowSpan: null, removed: true }),
];

/** Storage that reads fine and refuses every write, the way a full device does. */
const fullStorage = (): Storage =>
  ({
    getItem: () => null,
    setItem: () => {
      throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
    },
  }) as unknown as Storage;

describe('cardLayoutStorageKey', () => {
  it('names one entry per organization and page', () => {
    expect(cardLayoutStorageKey(FINANCES)).toBe('ml_card_grid_v1:org-123:finances');
    expect(cardLayoutStorageKey({ orgKey: ' org-9 ', page: 'home' })).toBe(
      'ml_card_grid_v1:org-9:home',
    );
  });

  it('uses one shared slot when the organization is missing or blank', () => {
    for (const orgKey of [null, undefined, '', '   ']) {
      expect(cardLayoutStorageKey({ orgKey, page: 'grants' })).toBe(
        'ml_card_grid_v1:default:grants',
      );
    }
  });
});

describe('parseSavedLayoutRows', () => {
  it('reads no rows from anything that is not a list', () => {
    for (const raw of [null, undefined, 'runway', 7, { key: 'runway' }]) {
      expect(parseSavedLayoutRows(raw)).toEqual([]);
    }
  });

  it('leaves out entries that are not rows, and rows without a key', () => {
    const raw = [null, 'runway', ['runway'], { order: 0 }, { key: '  ' }, { key: 'waiting' }];
    expect(parseSavedLayoutRows(raw).map((item) => item.key)).toEqual(['waiting']);
  });

  it('reads a span that is not a whole number of cells as the card default', () => {
    const [first, second] = parseSavedLayoutRows([
      { key: 'runway', order: 0, colSpan: 2, rowSpan: 1.5 },
      { key: 'income', order: 1, colSpan: 0, rowSpan: '2' },
    ]);
    expect(first).toEqual(row('runway', 0, { colSpan: 2, rowSpan: null }));
    expect(second).toEqual(row('income', 1, { colSpan: null, rowSpan: null }));
  });

  it('keeps the first row for a key', () => {
    const rows = parseSavedLayoutRows([
      { key: 'runway', order: 0, colSpan: 2, rowSpan: 2 },
      { key: 'runway', order: 5, colSpan: 1, rowSpan: 1 },
    ]);
    expect(rows).toEqual([row('runway', 0, { colSpan: 2, rowSpan: 2 })]);
  });

  it('numbers a row by its place when its order cannot be used', () => {
    const rows = parseSavedLayoutRows([
      { key: 'runway', order: -1 },
      { key: 'waiting', order: 'first' },
      { key: 'income', order: 9 },
    ]);
    expect(rows.map((item) => item.order)).toEqual([0, 1, 9]);
  });

  it('reads a row as removed only when it says so', () => {
    const rows = parseSavedLayoutRows([
      { key: 'runway', removed: true },
      { key: 'waiting', removed: 'yes' },
      { key: 'income' },
    ]);
    expect(rows.map((item) => item.removed)).toEqual([true, false, false]);
  });
});

describe('createLocalCardLayoutStore', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('loads no rows when nothing has been saved', async () => {
    const store = createLocalCardLayoutStore();
    expect(store.peek?.(FINANCES)).toBeNull();
    await expect(store.load(FINANCES)).resolves.toEqual([]);
  });

  it('saves a layout and reads it back synchronously via peek and asynchronously via load', async () => {
    const store = createLocalCardLayoutStore();
    await store.save(FINANCES, ARRANGED);
    expect(store.peek?.(FINANCES)).toEqual(ARRANGED);
    expect(createLocalCardLayoutStore().peek?.(FINANCES)).toEqual(ARRANGED);
    await expect(store.load(FINANCES)).resolves.toEqual(ARRANGED);
    await expect(createLocalCardLayoutStore().load(FINANCES)).resolves.toEqual(ARRANGED);
  });

  it('keeps organizations and pages apart', async () => {
    const store = createLocalCardLayoutStore();
    await store.save(FINANCES, ARRANGED);
    await store.save({ orgKey: 'org-123', page: 'grants' }, [row('deadlines', 0)]);
    await expect(store.load({ orgKey: 'org-456', page: 'finances' })).resolves.toEqual([]);
    await expect(store.load({ orgKey: 'org-123', page: 'grants' })).resolves.toEqual([
      row('deadlines', 0),
    ]);
    await expect(store.load(FINANCES)).resolves.toEqual(ARRANGED);
  });

  it('replaces the rows it is given and leaves every other saved row as it is', async () => {
    const store = createLocalCardLayoutStore();
    await store.save(FINANCES, ARRANGED);
    const moved = [row('waiting', 0), row('income', 1, { colSpan: 2 })];
    await store.save(FINANCES, moved);
    await expect(store.load(FINANCES)).resolves.toEqual([...moved, ARRANGED[0], ARRANGED[2]]);
    await store.save(FINANCES, []);
    await expect(store.load(FINANCES)).resolves.toEqual([...moved, ARRANGED[0], ARRANGED[2]]);
  });

  it('loads no rows from an entry that cannot be read, and saves over it', async () => {
    const store = createLocalCardLayoutStore();
    window.localStorage.setItem(cardLayoutStorageKey(FINANCES), '{"key":"runway"}');
    expect(store.peek?.(FINANCES)).toBeNull();
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    window.localStorage.setItem(cardLayoutStorageKey(FINANCES), '{not json');
    expect(store.peek?.(FINANCES)).toBeNull();
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await store.save(FINANCES, ARRANGED);
    expect(store.peek?.(FINANCES)).toEqual(ARRANGED);
    await expect(store.load(FINANCES)).resolves.toEqual(ARRANGED);
  });

  it('loads no rows, peeks null, and rejects a save when the device has no storage', async () => {
    const store = createLocalCardLayoutStore(() => null);
    expect(store.peek?.(FINANCES)).toBeNull();
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
  });

  it('loads no rows, and rejects a save, when reaching for storage throws', async () => {
    const store = createLocalCardLayoutStore(() => {
      throw new Error('blocked');
    });
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
  });

  it('rejects a save the device refuses, so the page can say it was not kept', async () => {
    const store = createLocalCardLayoutStore(fullStorage);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
  });

  it('has no storage where there is no browser, or where the browser blocks it', async () => {
    const store = createLocalCardLayoutStore();
    const storage = vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('Storage is blocked.', 'SecurityError');
    });
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
    storage.mockReturnValue(undefined as unknown as Storage);
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
    vi.restoreAllMocks();
    vi.stubGlobal('window', undefined);
    await expect(store.load(FINANCES)).resolves.toEqual([]);
    await expect(store.save(FINANCES, ARRANGED)).rejects.toThrow('could not store');
  });
});
