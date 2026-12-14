/**
 * A page's layout as the page holds it: read from its store once, merged with the
 * default from code, shown at once when a move is made and saved behind. Whatever the
 * store has to say about where the layout is kept, or why a save did not take, comes out
 * as one plain sentence for the page to show, never a silent failure.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { mergeLayout } from './cardLayout';
import type { CardLayoutScope, CardLayoutStore } from './cardLayoutStore';
import type { CardCatalog, CardLayout, SavedLayoutRow } from './gridTypes';

export interface UseCardLayoutArgs {
  store: CardLayoutStore;
  scope: CardLayoutScope;
  /** The page's default layout from code, through `defaultLayout`. */
  defaults: CardLayout;
  catalog: CardCatalog;
}

export interface CardLayoutState {
  /** Loading until the store has answered once. */
  status: 'loading' | 'ready';
  layout: CardLayout;
  /** One plain sentence about the layout's storage, when there is something to say. */
  notice: string | null;
  /** Shows the new layout at once and saves it behind. */
  change: (next: CardLayout) => void;
}

const NOT_READ = 'The saved card layout could not be read, so this page shows its usual one.';
const NOT_SAVED = 'The card layout could not be saved. The page still shows your change.';

function words(error: unknown, fallback: string): string {
  return error instanceof Error && error.message.trim() ? error.message : fallback;
}

/**
 * A layout as rows to save. A card at its own default size is saved with null spans, which
 * the table reads as "the card's default", so a store writes a size only when one was chosen.
 */
export function toSavedRows(layout: CardLayout, catalog: CardCatalog): SavedLayoutRow[] {
  return layout.map((item) => {
    const fallback = catalog.get(item.key)?.defaultSize;
    const asDefault =
      fallback && fallback.colSpan === item.colSpan && fallback.rowSpan === item.rowSpan;
    return {
      key: item.key,
      order: item.order,
      colSpan: asDefault ? null : item.colSpan,
      rowSpan: asDefault ? null : item.rowSpan,
      removed: item.removed,
    };
  });
}

export function useCardLayout({
  store,
  scope,
  defaults,
  catalog,
}: UseCardLayoutArgs): CardLayoutState {
  const { orgKey, page } = scope;
  const [rows, setRows] = useState<readonly SavedLayoutRow[] | null>(
    () => store.peek?.({ orgKey, page }) ?? null,
  );
  const [notice, setNotice] = useState<string | null>(null);
  const editVersionRef = useRef(0);

  useEffect(() => {
    let live = true;
    setRows(store.peek?.({ orgKey, page }) ?? null);
    setNotice(null);
    const versionAtLoad = editVersionRef.current;
    const unsubscribe = store.subscribe?.((said) => live && setNotice(said));
    store.load({ orgKey, page }).then(
      (saved) => {
        if (live && editVersionRef.current === versionAtLoad) setRows(saved);
      },
      (error: unknown) => {
        if (!live || editVersionRef.current !== versionAtLoad) return;
        setRows((current) => current ?? []);
        setNotice(words(error, NOT_READ));
      },
    );
    return () => {
      live = false;
      unsubscribe?.();
    };
  }, [store, orgKey, page]);

  const layout = useMemo(
    () => mergeLayout(defaults, rows ?? [], catalog),
    [defaults, rows, catalog],
  );

  const change = (next: CardLayout) => {
    editVersionRef.current += 1;
    const saved = toSavedRows(next, catalog);
    setRows(saved);
    store.save({ orgKey, page }, saved).catch((error: unknown) => {
      setNotice(words(error, NOT_SAVED));
    });
  };

  return { status: rows === null ? 'loading' : 'ready', layout, notice, change };
}
