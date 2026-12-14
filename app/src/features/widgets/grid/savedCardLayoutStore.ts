/**
 * The layout store over the saved table, shared by everyone in the organization
 * (spec.md, "Storage"). With no rows the page shows its default layout from code; the
 * first save writes a row for every card on the page; after that cards change one at a
 * time. Loaded and saved rows are cached per API instance (and mirrored to a best-effort
 * `localStorage` shadow cache for the default API) so `peek` resolves synchronously across
 * tab switches and reloads while `load` revalidates in the background. When the table
 * cannot be read or written, the store falls back to this device's storage for the rest of
 * the session and says so once, in plain words, through `subscribe`.
 */
import { workspaceCardLayoutApi, workspaceWorkflowPlacementApi } from '@api';
import type { WorkspaceCardLayout, WorkspaceCardTab, WorkspaceWorkflowPlacement } from '@api';
import { createLocalCardLayoutStore, parseSavedLayoutRows } from './cardLayoutStore';
import type { CardLayoutScope, CardLayoutStore } from './cardLayoutStore';
import type { CardPage, SavedLayoutRow } from './gridTypes';

/** The slice of `@api` the store calls, so a test can stand in for the table. */
export interface SavedLayoutApi {
  layout: Pick<typeof workspaceCardLayoutApi, 'load' | 'arrange'>;
  placements: Pick<typeof workspaceWorkflowPlacementApi, 'keep' | 'remove' | 'move' | 'resize'>;
}

export interface SavedCardLayoutStoreOptions {
  api?: SavedLayoutApi;
  /** The store used when the table cannot be. Left out: this device's storage. */
  fallback?: CardLayoutStore;
}

export const FALLBACK_NOTICE =
  'The shared card layout is not available right now, so this page keeps its arrangement on this device only.';

let defaultApiSingleton: SavedLayoutApi | null = null;

function getDefaultApi(): SavedLayoutApi {
  defaultApiSingleton ??= {
    layout: workspaceCardLayoutApi,
    placements: workspaceWorkflowPlacementApi,
  };
  return defaultApiSingleton;
}

const SHADOW_CACHE_PREFIX = 'ml_saved_card_layout_cache_v1:';

/**
 * The word each page's rows are saved under. Finances is `financials` in the table. The
 * case management rooms have no word yet: the table's check only accepts these five, so
 * those pages keep their arrangement on this device until the table learns them.
 */
const TAB: Partial<Record<CardPage, WorkspaceCardTab>> = {
  home: 'home',
  finances: 'financials',
  grants: 'grants',
  donors: 'donors',
  programs: 'programs',
};

function tabFor(page: CardPage): WorkspaceCardTab {
  const tab = TAB[page];
  if (!tab) throw new Error(`No saved layout table word for page: ${page}`);
  return tab;
}

type ApiResult<T> = { data: T | null; error: { message: string } | null };

let memoryCache = new WeakMap<SavedLayoutApi, Map<string, readonly SavedLayoutRow[]>>();
let inflightLoads = new WeakMap<SavedLayoutApi, Map<string, Promise<SavedLayoutRow[]>>>();
let cacheVersions = new WeakMap<SavedLayoutApi, Map<string, number>>();

function getApiMap<V>(
  mapByApi: WeakMap<SavedLayoutApi, Map<string, V>>,
  api: SavedLayoutApi,
): Map<string, V> {
  let inner = mapByApi.get(api);
  if (!inner) {
    inner = new Map<string, V>();
    mapByApi.set(api, inner);
  }
  return inner;
}

const cacheKeyFor = (orgKey: string, page: CardPage): string => `${orgKey}:${page}`;
const shadowKeyFor = (orgKey: string, page: CardPage): string =>
  `${SHADOW_CACHE_PREFIX}${orgKey}:${page}`;

function readVersion(api: SavedLayoutApi, cacheKey: string): number {
  return cacheVersions.get(api)?.get(cacheKey) ?? 0;
}

function bumpVersion(api: SavedLayoutApi, cacheKey: string): number {
  const versions = getApiMap(cacheVersions, api);
  const next = (versions.get(cacheKey) ?? 0) + 1;
  versions.set(cacheKey, next);
  return next;
}

function readShadowRows(orgKey: string, page: CardPage): SavedLayoutRow[] | null {
  try {
    const storage = typeof window === 'undefined' ? null : window.localStorage;
    const raw = storage?.getItem(shadowKeyFor(orgKey, page));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parseSavedLayoutRows(parsed) : null;
  } catch {
    return null;
  }
}

function writeShadowRows(
  orgKey: string,
  page: CardPage,
  rows: readonly SavedLayoutRow[] | null,
): void {
  try {
    const storage = typeof window === 'undefined' ? null : window.localStorage;
    if (!storage) return;
    const key = shadowKeyFor(orgKey, page);
    if (rows === null) {
      storage.removeItem?.(key);
    } else {
      storage.setItem(key, JSON.stringify(rows));
    }
  } catch {
    // Shadow storage is best-effort acceleration; never block or trigger fallback on quota errors.
  }
}

function setCachedRows(
  api: SavedLayoutApi,
  isDefaultApi: boolean,
  orgKey: string,
  page: CardPage,
  rows: readonly SavedLayoutRow[],
): void {
  getApiMap(memoryCache, api).set(cacheKeyFor(orgKey, page), rows);
  if (isDefaultApi) writeShadowRows(orgKey, page, rows);
}

function restoreCachedRows(
  api: SavedLayoutApi,
  isDefaultApi: boolean,
  orgKey: string,
  page: CardPage,
  previousMemory: readonly SavedLayoutRow[] | undefined,
  previousShadow: readonly SavedLayoutRow[] | null,
): void {
  const cacheKey = cacheKeyFor(orgKey, page);
  const mem = getApiMap(memoryCache, api);
  if (previousMemory === undefined) {
    mem.delete(cacheKey);
  } else {
    mem.set(cacheKey, previousMemory);
  }
  if (isDefaultApi) writeShadowRows(orgKey, page, previousShadow);
}

function peekCachedRows(
  api: SavedLayoutApi,
  isDefaultApi: boolean,
  orgKey: string,
  page: CardPage,
): readonly SavedLayoutRow[] | null {
  const cacheKey = cacheKeyFor(orgKey, page);
  const inMemory = memoryCache.get(api)?.get(cacheKey);
  if (inMemory !== undefined) return inMemory;
  if (!isDefaultApi) return null;
  const fromShadow = readShadowRows(orgKey, page);
  if (fromShadow !== null) {
    getApiMap(memoryCache, api).set(cacheKey, fromShadow);
  }
  return fromShadow;
}

/** The data of a result, or a thrown error carrying the API's own words. */
async function must<T>(pending: Promise<ApiResult<T>>): Promise<T> {
  const result = await pending;
  if (result.error || result.data === null) {
    throw new Error(result.error?.message ?? 'The page layout could not be read.');
  }
  return result.data;
}

/** The saved layout as rows: the cards on the page in order, then the removed ones. */
function toRows(saved: WorkspaceCardLayout): SavedLayoutRow[] {
  const row = (item: WorkspaceWorkflowPlacement, order: number, removed: boolean) => ({
    key: item.key,
    order,
    colSpan: item.colSpan,
    rowSpan: item.rowSpan,
    removed,
  });
  const live = saved.placements.map((item, order) => row(item, order, false));
  return [...live, ...saved.removed.map((item, i) => row(item, live.length + i, true))];
}

const byOrder = (a: SavedLayoutRow, b: SavedLayoutRow) => a.order - b.order;

function mergeOptimisticRows(
  previous: readonly SavedLayoutRow[] | null,
  rows: readonly SavedLayoutRow[],
): SavedLayoutRow[] {
  const seen = new Set(rows.map((item) => item.key));
  const untouched = (previous ?? []).filter((item) => !seen.has(item.key));
  const combined = [...rows, ...untouched];
  const live = combined.filter((item) => !item.removed).sort(byOrder);
  const removed = combined.filter((item) => item.removed).sort(byOrder);
  return [...live, ...removed].map((item, order) => ({
    key: item.key,
    order,
    colSpan: item.colSpan,
    rowSpan: item.rowSpan,
    removed: item.removed,
  }));
}

function fetchLayoutRows(
  api: SavedLayoutApi,
  isDefaultApi: boolean,
  orgKey: string,
  page: CardPage,
): Promise<SavedLayoutRow[]> {
  const cacheKey = cacheKeyFor(orgKey, page);
  const inflight = getApiMap(inflightLoads, api);
  const existing = inflight.get(cacheKey);
  if (existing) return existing;

  const versionAtStart = readVersion(api, cacheKey);
  const pending = must(api.layout.load(orgKey, tabFor(page), null))
    .then((saved) => {
      const rows = toRows(saved);
      if (readVersion(api, cacheKey) === versionAtStart) {
        setCachedRows(api, isDefaultApi, orgKey, page, rows);
      }
      return rows;
    })
    .finally(() => {
      if (inflight.get(cacheKey) === pending) {
        inflight.delete(cacheKey);
      }
    });

  inflight.set(cacheKey, pending);
  return pending;
}

/**
 * Brings the saved rows to the rows given, one card at a time: a card new to the page is
 * kept, a card whose place or size changed is moved or resized, and a removed card is
 * taken off. A saved card the rows do not name is left as it is (`CardLayoutStore.save`).
 */
async function writeChanges(
  api: SavedLayoutApi,
  org: string,
  tab: WorkspaceCardTab,
  saved: WorkspaceCardLayout,
  rows: readonly SavedLayoutRow[],
): Promise<void> {
  const live = new Map<string, WorkspaceWorkflowPlacement>(
    saved.placements.map((item) => [item.key, item]),
  );
  for (const row of [...rows].sort(byOrder)) {
    const current = live.get(row.key);
    if (row.removed) {
      if (current) await must(api.placements.remove(org, tab, null, current.id));
      continue;
    }
    let placement = current ?? (await must(api.placements.keep(org, tab, null, row.key)));
    if (placement.position !== row.order) {
      placement = await must(api.placements.move(org, tab, null, placement.id, row.order));
    }
    if (placement.colSpan !== row.colSpan || placement.rowSpan !== row.rowSpan) {
      const size = { colSpan: row.colSpan, rowSpan: row.rowSpan };
      await must(api.placements.resize(org, tab, null, placement.id, size));
    }
  }
}

async function writeRows(
  api: SavedLayoutApi,
  org: string,
  tab: WorkspaceCardTab,
  rows: readonly SavedLayoutRow[],
): Promise<void> {
  let saved = await must(api.layout.load(org, tab, null));
  if (!saved.arranged) {
    const cards = rows
      .filter((row) => !row.removed)
      .sort(byOrder)
      .map(({ key, colSpan, rowSpan }) => ({ key, colSpan, rowSpan }));
    if (cards.length === 0) return;
    const arranged = await must(api.layout.arrange(org, tab, null, cards));
    if (arranged.written) return;
    // A teammate arranged the page in the same moment. This change goes on top of theirs.
    saved = arranged;
  }
  await writeChanges(api, org, tab, saved, rows);
}

/**
 * Prefetches and caches an organization's saved layout for `page` on the default API so a
 * subsequent `createSavedCardLayoutStore().peek({ orgKey, page })` resolves synchronously.
 */
export async function warmSavedCardLayout(
  orgKey: string,
  page: CardPage,
): Promise<readonly SavedLayoutRow[]> {
  const key = orgKey.trim();
  if (!key) return [];
  const defaultApi = getDefaultApi();
  const existing = memoryCache.get(defaultApi)?.get(cacheKeyFor(key, page));
  if (existing !== undefined) return existing;
  try {
    return await fetchLayoutRows(defaultApi, true, key, page);
  } catch {
    return readShadowRows(key, page) ?? [];
  }
}

/** Clears in-memory and shadow `localStorage` layout caches between unit tests. */
export function resetSavedCardLayoutCacheForTests(): void {
  defaultApiSingleton = null;
  memoryCache = new WeakMap();
  inflightLoads = new WeakMap();
  cacheVersions = new WeakMap();
  try {
    const storage = typeof window === 'undefined' ? null : window.localStorage;
    if (!storage || typeof storage.length !== 'number' || typeof storage.key !== 'function') return;
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key?.startsWith(SHADOW_CACHE_PREFIX)) keys.push(key);
    }
    keys.forEach((key) => storage.removeItem?.(key));
  } catch {
    // Ignore unavailable storage in test environments.
  }
}

/**
 * A store on the saved table. The organization is `scope.orgKey`; with none there is
 * nothing to share, so the fallback store is used without a word. After the table fails
 * once, read or write, every call goes to the fallback until the page is opened again.
 */
export function createSavedCardLayoutStore(
  options: SavedCardLayoutStoreOptions = {},
): CardLayoutStore {
  const isDefaultApi = options.api === undefined;
  const api = options.api ?? getDefaultApi();
  const fallback = options.fallback ?? createLocalCardLayoutStore();
  const listeners = new Set<(notice: string) => void>();
  let onDevice = false;
  let notice: string | null = null;

  const fallBack = () => {
    if (onDevice) return;
    onDevice = true;
    notice = FALLBACK_NOTICE;
    listeners.forEach((listener) => listener(FALLBACK_NOTICE));
  };
  const org = (scope: CardLayoutScope): string | null => {
    const value = (scope.orgKey ?? '').trim();
    // A page the table cannot hold stays on this device quietly: nothing failed.
    if (!TAB[scope.page]) return null;
    return !onDevice && value ? value : null;
  };

  return {
    peek(scope) {
      const key = org(scope);
      if (!key) return fallback.peek?.(scope) ?? null;
      return peekCachedRows(api, isDefaultApi, key, scope.page);
    },
    async load(scope) {
      const key = org(scope);
      if (!key) return fallback.load(scope);
      try {
        return await fetchLayoutRows(api, isDefaultApi, key, scope.page);
      } catch {
        fallBack();
        return fallback.load(scope);
      }
    },
    async save(scope, rows) {
      const key = org(scope);
      if (key) {
        const cacheKey = cacheKeyFor(key, scope.page);
        const previousMemory = memoryCache.get(api)?.get(cacheKey);
        const previousShadow = isDefaultApi ? readShadowRows(key, scope.page) : null;
        const baseline = previousMemory ?? previousShadow;
        bumpVersion(api, cacheKey);
        inflightLoads.get(api)?.delete(cacheKey);
        setCachedRows(api, isDefaultApi, key, scope.page, mergeOptimisticRows(baseline, rows));
        try {
          await writeRows(api, key, tabFor(scope.page), rows);
          return;
        } catch {
          restoreCachedRows(api, isDefaultApi, key, scope.page, previousMemory, previousShadow);
          fallBack();
        }
      }
      await fallback.save(scope, rows);
    },
    subscribe(listener) {
      listeners.add(listener);
      if (notice) listener(notice);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
