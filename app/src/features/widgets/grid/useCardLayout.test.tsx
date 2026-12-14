import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { cardCatalog, defaultLayout, reorderCard } from './cardLayout';
import type { CardLayoutScope, CardLayoutStore } from './cardLayoutStore';
import { cardSize as s, defineCard } from './cardSizes';
import type { SavedLayoutRow } from './gridTypes';
import { useCardLayout } from './useCardLayout';

const runway = defineCard({
  key: 'runway',
  title: 'Cash on hand',
  page: 'finances',
  group: 'money-totals',
  size: { min: s(1, 1), max: s(4, 2), defaultSize: s(2, 2) },
});
const waiting = defineCard({
  key: 'waiting',
  title: 'Waiting on you',
  page: 'finances',
  group: 'money-totals',
  size: 'fixed',
});
const catalog = cardCatalog('finances', [runway, waiting]);
const defaults = defaultLayout(['runway', 'waiting'], catalog);

const row = (key: string, order: number, more: Partial<SavedLayoutRow> = {}): SavedLayoutRow => ({
  key,
  order,
  colSpan: null,
  rowSpan: null,
  removed: false,
  ...more,
});

describe('useCardLayout', () => {
  it('starts ready on frame 1 when store.peek hits cache and updates after background revalidation', async () => {
    let resolveServer!: (rows: SavedLayoutRow[]) => void;
    const cachedRows = [row('waiting', 0), row('runway', 1, { colSpan: 4, rowSpan: 2 })];
    const store: CardLayoutStore = {
      peek: vi.fn(() => cachedRows),
      load: vi.fn(
        () =>
          new Promise<SavedLayoutRow[]>((resolve) => {
            resolveServer = resolve;
          }),
      ),
      save: vi.fn(() => Promise.resolve()),
    };

    const { result } = renderHook(() =>
      useCardLayout({
        store,
        scope: { orgKey: 'org-a', page: 'finances' },
        defaults,
        catalog,
      }),
    );

    // Frame 1: ready synchronously from peek, before store.load resolves.
    expect(result.current.status).toBe('ready');
    expect(result.current.layout.map((item) => [item.key, item.colSpan])).toEqual([
      ['waiting', 1],
      ['runway', 4],
    ]);

    // Server returns updated order/size in the background.
    await act(async () => {
      resolveServer([row('runway', 0, { colSpan: 3, rowSpan: 2 }), row('waiting', 1)]);
    });
    expect(result.current.status).toBe('ready');
    expect(result.current.layout.map((item) => [item.key, item.colSpan])).toEqual([
      ['runway', 3],
      ['waiting', 1],
    ]);
  });

  it('never flashes back to loading when switching between scopes present in store.peek', async () => {
    const byPage = new Map<string, readonly SavedLayoutRow[]>([
      ['org-a:finances', [row('waiting', 0), row('runway', 1)]],
      ['org-a:home', [row('runway', 0, { colSpan: 4, rowSpan: 2 }), row('waiting', 1)]],
    ]);
    const store: CardLayoutStore = {
      peek: ({ orgKey, page }) => byPage.get(`${orgKey}:${page}`) ?? null,
      load: ({ orgKey, page }) => Promise.resolve([...(byPage.get(`${orgKey}:${page}`) ?? [])]),
      save: () => Promise.resolve(),
    };

    const { result, rerender } = renderHook(
      ({ scope }: { scope: CardLayoutScope }) => useCardLayout({ store, scope, defaults, catalog }),
      { initialProps: { scope: { orgKey: 'org-a', page: 'finances' } } },
    );

    expect(result.current.status).toBe('ready');
    expect(result.current.layout.map((item) => item.key)).toEqual(['waiting', 'runway']);
    await act(() => Promise.resolve());

    rerender({ scope: { orgKey: 'org-a', page: 'home' } });
    expect(result.current.status).toBe('ready');
    await act(() => Promise.resolve());
    expect(result.current.layout.map((item) => [item.key, item.colSpan])).toEqual([
      ['runway', 4],
      ['waiting', 1],
    ]);
  });

  it('does not let an in-flight background load overwrite an optimistic user edit', async () => {
    let resolveLoad!: (rows: SavedLayoutRow[]) => void;
    const store: CardLayoutStore = {
      peek: () => [row('runway', 0), row('waiting', 1)],
      load: () =>
        new Promise<SavedLayoutRow[]>((resolve) => {
          resolveLoad = resolve;
        }),
      save: vi.fn(() => Promise.resolve()),
    };

    const { result } = renderHook(() =>
      useCardLayout({
        store,
        scope: { orgKey: 'org-a', page: 'finances' },
        defaults,
        catalog,
      }),
    );

    act(() => {
      result.current.change(reorderCard(result.current.layout, 'waiting', 'runway'));
    });
    expect(result.current.layout.map((item) => item.key)).toEqual(['waiting', 'runway']);

    await act(async () => {
      resolveLoad([row('runway', 0), row('waiting', 1)]);
    });
    expect(result.current.layout.map((item) => item.key)).toEqual(['waiting', 'runway']);
  });
});
