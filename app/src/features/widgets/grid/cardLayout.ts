/**
 * A page's layout: the default from code merged with what the organization saved, and
 * the moves a person makes on it (spec.md, "The grid" and "Storage"). Every function is
 * pure. A move that changes nothing returns the layout it was given, so the caller can
 * skip the save.
 */
import { clampCardSize, sameSize } from './cardSizes';
import type {
  CardCatalog,
  CardDefinition,
  CardLayout,
  CardPage,
  CardSize,
  LayoutItem,
  SavedLayoutRow,
} from './gridTypes';

/** The key a card is saved under on a page: bare on its own page, `<page>.<key>` when borrowed. */
export function placementKey(card: Pick<CardDefinition, 'key' | 'page'>, onPage: CardPage): string {
  return card.page === onPage ? card.key : `${card.page}.${card.key}`;
}

/** Every card a page can show, by the key it is saved under there. A repeated key keeps its first card. */
export function cardCatalog(page: CardPage, cards: readonly CardDefinition[]): CardCatalog {
  const catalog = new Map<string, CardDefinition>();
  for (const card of cards) {
    const key = placementKey(card, page);
    if (!catalog.has(key)) catalog.set(key, card);
  }
  return catalog;
}

/** One entry of a page's layout in code: a key at the card's default size, or at a size for this page. */
export type LayoutSeed = string | { key: string; size: CardSize };

const rank = (order: number): number => (Number.isFinite(order) ? order : Number.MAX_SAFE_INTEGER);

/** Visible cards first, removed ones after, each group in the order given, numbered from zero. */
function inOrder(items: readonly LayoutItem[]): LayoutItem[] {
  const sorted = [
    ...items.filter((item) => !item.removed),
    ...items.filter((item) => item.removed),
  ];
  return sorted.map((item, index) => (item.order === index ? item : { ...item, order: index }));
}

/**
 * Turns rows into a layout. A key the catalog does not know is ignored. A key with two
 * rows keeps a visible one over a removed one, else the first. A null span takes the
 * size the page's code gives that card, else the card's own default, and every size is
 * kept inside the card's limits.
 */
function resolve(
  rows: readonly SavedLayoutRow[],
  fromCode: ReadonlyMap<string, CardSize>,
  catalog: CardCatalog,
): LayoutItem[] {
  const kept = new Map<string, { row: SavedLayoutRow; card: CardDefinition }>();
  for (const row of rows) {
    const card = catalog.get(row.key);
    const prior = kept.get(row.key);
    if (card && (!prior || (prior.row.removed && !row.removed))) kept.set(row.key, { row, card });
  }
  const items = [...kept.values()]
    .sort((a, b) => rank(a.row.order) - rank(b.row.order))
    .map(({ row, card }): LayoutItem => {
      const base = fromCode.get(row.key) ?? card.defaultSize;
      const size = clampCardSize(
        { colSpan: row.colSpan ?? base.colSpan, rowSpan: row.rowSpan ?? base.rowSpan },
        card,
      );
      return { key: row.key, order: row.order, ...size, removed: row.removed === true };
    });
  return inOrder(items);
}

/** The default layout from code, in the order written. An unknown or repeated key is left out. */
export function defaultLayout(seeds: readonly LayoutSeed[], catalog: CardCatalog): CardLayout {
  const rows = seeds.map((seed, order): SavedLayoutRow => {
    const size = typeof seed === 'string' ? null : seed.size;
    return {
      key: typeof seed === 'string' ? seed : seed.key,
      order,
      colSpan: size ? size.colSpan : null,
      rowSpan: size ? size.rowSpan : null,
      removed: false,
    };
  });
  return resolve(rows, new Map(), catalog);
}

/**
 * The layout a page shows. With no saved rows it is the default from code. Once any row
 * the catalog knows is saved, the saved rows are the whole layout: a default card with
 * no row is not on the page, and a removed row stays hidden.
 */
export function mergeLayout(
  defaults: CardLayout,
  saved: readonly SavedLayoutRow[],
  catalog: CardCatalog,
): CardLayout {
  const fromCode = new Map<string, CardSize>(defaults.map((item) => [item.key, item]));
  const arranged = resolve(saved, fromCode, catalog);
  return arranged.length > 0 ? arranged : resolve(defaults, fromCode, catalog);
}

/** The cards on the page, in order. */
export function visibleItems(layout: CardLayout): LayoutItem[] {
  return layout.filter((item) => !item.removed);
}

/** Keys the gallery offers: every card the page can show that is not on it, in catalog order. */
export function galleryKeys(layout: CardLayout, catalog: CardCatalog): string[] {
  const onPage = new Set(visibleItems(layout).map((item) => item.key));
  return [...catalog.keys()].filter((key) => !onPage.has(key));
}

/** Moves a card to a place among the cards on the page, counted from zero. */
export function moveCard(layout: CardLayout, key: string, toIndex: number): CardLayout {
  const visible = visibleItems(layout);
  const moved = visible.find((item) => item.key === key);
  const to = Math.min(Math.max(Math.trunc(toIndex) || 0, 0), visible.length - 1);
  if (!moved || visible[to] === moved) return layout;
  const rest = visible.filter((item) => item !== moved);
  rest.splice(to, 0, moved);
  return inOrder([...rest, ...layout.filter((item) => item.removed)]);
}

/** Drops a dragged card on another: it takes that card's place and the cards between shift. */
export function reorderCard(layout: CardLayout, key: string, overKey: string): CardLayout {
  const to = visibleItems(layout).findIndex((item) => item.key === overKey);
  return to === -1 ? layout : moveCard(layout, key, to);
}

/**
 * Puts a card on the page, after the others. A card that was removed comes back at the
 * size it had; a card new to the page starts at its default size.
 */
export function addCard(layout: CardLayout, key: string, catalog: CardCatalog): CardLayout {
  const card = catalog.get(key);
  const existing = layout.find((item) => item.key === key);
  if (!card || (existing && !existing.removed)) return layout;
  const size = clampCardSize(existing ?? card.defaultSize, card);
  const added: LayoutItem = { key, order: layout.length, ...size, removed: false };
  return inOrder([...layout.filter((item) => item.key !== key), added]);
}

/** Takes a card off the page and back to the gallery. Its row is kept, marked removed. */
export function removeCard(layout: CardLayout, key: string): CardLayout {
  if (!layout.some((item) => item.key === key && !item.removed)) return layout;
  return inOrder(layout.map((item) => (item.key === key ? { ...item, removed: true } : item)));
}

/** Sets a card's size, kept inside the card's limits. */
export function resizeCard(
  layout: CardLayout,
  key: string,
  size: CardSize,
  catalog: CardCatalog,
): CardLayout {
  const card = catalog.get(key);
  const item = layout.find((entry) => entry.key === key);
  if (!card || !item) return layout;
  const next = clampCardSize(size, card);
  if (sameSize(next, item)) return layout;
  return layout.map((entry) => (entry.key === key ? { ...entry, ...next } : entry));
}
