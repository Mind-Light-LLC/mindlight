/**
 * Where a page's card layout is kept. The grid talks to a `CardLayoutStore` and never to
 * a table or to browser storage, so the same page works on this device's storage (the
 * preview page and tests) and on the saved table shared by the whole organization.
 */
import type { CardPage, SavedLayoutRow } from './gridTypes';

/** One layout: an organization's arrangement of one page. */
export interface CardLayoutScope {
  /** The organization's id. Blank or missing reads as one shared `default` slot. */
  orgKey: string | null | undefined;
  page: CardPage;
}

export interface CardLayoutStore {
  /**
   * Synchronous read of rows already held in memory or on-device storage for `scope`, or
   * `null` when nothing is cached yet so the caller knows a background load is still needed.
   */
  peek?(scope: CardLayoutScope): readonly SavedLayoutRow[] | null;
  /**
   * The saved rows for a page, removed ones included. No rows means nobody has arranged
   * the page yet, so it shows the default layout from code. Rejects when the store
   * could not be read, so the page can say so and offer a retry.
   */
  load(scope: CardLayoutScope): Promise<SavedLayoutRow[]>;
  /**
   * Saves these rows for a page. Each replaces the saved row with the same key, and a
   * saved row whose key is not among them is left as it is, so nobody drops a card they
   * were not shown (access.md). Rejects when the rows were not stored.
   */
  save(scope: CardLayoutScope, rows: readonly SavedLayoutRow[]): Promise<void>;
  /**
   * Set by a store with something to say about where the layout is kept, for example
   * that it fell back to this device. The listener hears each notice once, in plain
   * words, and a notice already given is repeated to a listener that arrives later.
   */
  subscribe?(listener: (notice: string) => void): () => void;
}

const STORAGE_PREFIX = 'ml_card_grid_v1:';
const NOT_STORED = 'This device could not store the card layout.';

/** The storage key for one organization's arrangement of one page. */
export function cardLayoutStorageKey(scope: CardLayoutScope): string {
  const org = (scope.orgKey ?? 'default').trim() || 'default';
  return `${STORAGE_PREFIX}${org}:${scope.page}`;
}

function wholeSpan(value: unknown): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 ? value : null;
}

/**
 * Reads rows back from stored JSON. Anything that is not a row is left out, a span that
 * is not a whole number of cells reads as the card's default, and a key keeps its first
 * row only. Whether a key is a card this page knows is `mergeLayout`'s call.
 */
export function parseSavedLayoutRows(raw: unknown): SavedLayoutRow[] {
  if (!Array.isArray(raw)) return [];
  const rows: SavedLayoutRow[] = [];
  const seen = new Set<string>();
  raw.forEach((entry: unknown, index: number) => {
    if (!entry || typeof entry !== 'object') return;
    const record = entry as Record<string, unknown>;
    const key = typeof record.key === 'string' ? record.key.trim() : '';
    if (!key || seen.has(key)) return;
    seen.add(key);
    const order = record.order;
    rows.push({
      key,
      order: typeof order === 'number' && Number.isInteger(order) && order >= 0 ? order : index,
      colSpan: wholeSpan(record.colSpan),
      rowSpan: wholeSpan(record.rowSpan),
      removed: record.removed === true,
    });
  });
  return rows;
}

/** This device's storage. Reading it throws when storage is blocked; the store catches that. */
function browserStorage(): Storage | null {
  return typeof window === 'undefined' ? null : window.localStorage;
}

/** Synchronous read of stored rows when a valid entry exists, or `null` when absent. */
function peekRows(getStorage: () => Storage | null, key: string): SavedLayoutRow[] | null {
  try {
    const raw = getStorage()?.getItem(key);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parseSavedLayoutRows(parsed) : null;
  } catch {
    return null;
  }
}

/** The rows in one entry. Nothing saved, or an entry that cannot be read, is no rows. */
function readRows(getStorage: () => Storage | null, key: string): SavedLayoutRow[] {
  return peekRows(getStorage, key) ?? [];
}

/**
 * A store on this device's own storage, one entry per organization and page. Loading
 * never rejects: nothing saved, or an entry that cannot be read, is the default layout.
 * Saving rejects when the device will not store it (blocked, private mode, or full).
 */
export function createLocalCardLayoutStore(
  getStorage: () => Storage | null = browserStorage,
): CardLayoutStore {
  return {
    peek(scope) {
      return peekRows(getStorage, cardLayoutStorageKey(scope));
    },
    load(scope) {
      return Promise.resolve(readRows(getStorage, cardLayoutStorageKey(scope)));
    },
    save(scope, rows) {
      try {
        const storage = getStorage();
        if (!storage) return Promise.reject(new Error(NOT_STORED));
        const key = cardLayoutStorageKey(scope);
        // A key keeps its first row, so the rows given win over the ones already saved.
        const kept = readRows(() => storage, key);
        storage.setItem(key, JSON.stringify(parseSavedLayoutRows([...rows, ...kept])));
        return Promise.resolve();
      } catch {
        return Promise.reject(new Error(NOT_STORED));
      }
    },
  };
}
