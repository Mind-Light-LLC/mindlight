import { describe, expect, it } from 'vitest';
import {
  addCard,
  cardCatalog,
  defaultLayout,
  galleryKeys,
  mergeLayout,
  moveCard,
  placementKey,
  removeCard,
  reorderCard,
  resizeCard,
  visibleItems,
} from './cardLayout';
import { cardSize as s, defineCard } from './cardSizes';
import type { CardSpec } from './cardSizes';
import type { CardLayout, CardPage, SavedLayoutRow } from './gridTypes';

const card = (key: string, page: CardPage, size: CardSpec['size']) =>
  defineCard({ key, title: key, page, group: 'money-totals', size });
const runway = card('runway', 'finances', { min: s(1, 1), max: s(4, 2), defaultSize: s(2, 2) });
const waiting = card('waiting', 'finances', 'fixed');
const income = card('income', 'finances', { min: s(1, 1), max: s(4, 2), defaultSize: s(2, 2) });
const funds = card('funds', 'finances', { min: s(1, 1), max: s(2, 2), defaultSize: s(1, 2) });
const payroll = card('payroll', 'finances', 'fixed');
const matches = card('matches', 'grants', { min: s(1, 1), max: s(2, 2) });
const catalog = cardCatalog('finances', [runway, waiting, income, funds, payroll, matches]);

const row = (key: string, order: number, colSpan: number | null, rowSpan: number | null) =>
  ({ key, order, colSpan, rowSpan, removed: false }) satisfies SavedLayoutRow;
const gone = (key: string, order: number) => ({ ...row(key, order, 1, 1), removed: true });
/** A layout as short lines: order, key, size, and whether the card was removed. */
const show = (layout: CardLayout) =>
  layout.map((e) => `${e.order} ${e.key} ${e.colSpan}x${e.rowSpan}${e.removed ? ' removed' : ''}`);
const keys = (layout: CardLayout) => visibleItems(layout).map((entry) => entry.key);
/** Frozen all the way down, so a function that changed its input would throw. */
const frozen = (layout: CardLayout): CardLayout =>
  Object.freeze(layout.map((entry) => Object.freeze({ ...entry })));

const DEFAULTS = frozen(defaultLayout(['runway', 'waiting', 'income', 'funds'], catalog));
const DEFAULT_LINES = ['0 runway 2x2', '1 waiting 1x1', '2 income 2x2', '3 funds 1x2'];

describe('placementKey and cardCatalog', () => {
  it('saves a card under its bare key on its own page and a page prefix elsewhere', () => {
    expect(placementKey(runway, 'finances')).toBe('runway');
    expect(placementKey(runway, 'home')).toBe('finances.runway');
  });

  it('lists every card a page can show by the key it is saved under there', () => {
    const own = ['runway', 'waiting', 'income', 'funds', 'payroll'];
    expect([...catalog.keys()]).toEqual([...own, 'grants.matches']);
    expect(cardCatalog('home', [runway]).has('runway')).toBe(false);
    expect(cardCatalog('home', [runway]).get('finances.runway')).toBe(runway);
  });

  it('keeps the first card when a key is repeated', () => {
    const again = { ...runway, title: 'Another runway' };
    expect(cardCatalog('finances', [runway, again]).get('runway')).toBe(runway);
  });
});

describe('defaultLayout', () => {
  it('places the cards in the order written, each at its default size', () => {
    expect(show(DEFAULTS)).toEqual(DEFAULT_LINES);
    expect(DEFAULTS[0]).toEqual({
      key: 'runway',
      order: 0,
      colSpan: 2,
      rowSpan: 2,
      removed: false,
    });
  });

  it('takes a size written for this page, kept inside the limits of the card', () => {
    const seeds = [
      { key: 'runway', size: s(1, 1) },
      { key: 'funds', size: s(4, 2) },
    ];
    expect(show(defaultLayout(seeds, catalog))).toEqual(['0 runway 1x1', '1 funds 2x2']);
  });

  it('leaves out a key the catalog does not know, and keeps the first of a repeated key', () => {
    const seeds = ['runway', 'retired-card', 'waiting', { key: 'runway', size: s(1, 1) }];
    expect(show(defaultLayout(seeds, catalog))).toEqual(['0 runway 2x2', '1 waiting 1x1']);
    expect(defaultLayout([], catalog)).toEqual([]);
  });
});

describe('mergeLayout', () => {
  it('is the default layout when nothing is saved', () => {
    expect(mergeLayout(DEFAULTS, [], catalog)).toEqual(DEFAULTS);
  });

  it('is the saved rows only once any row is saved', () => {
    const layout = mergeLayout(DEFAULTS, [row('income', 0, 1, 1), row('runway', 1, 4, 2)], catalog);
    expect(show(layout)).toEqual(['0 income 1x1', '1 runway 4x2']);
    expect(galleryKeys(layout, catalog)).toEqual(['waiting', 'funds', 'payroll', 'grants.matches']);
  });

  it('keeps a removed row hidden, after the cards on the page', () => {
    const saved = [row('runway', 0, 2, 2), gone('waiting', 1), row('funds', 2, 1, 2)];
    const layout = mergeLayout(DEFAULTS, saved, catalog);
    expect(keys(layout)).toEqual(['runway', 'funds']);
    expect(show(layout)).toEqual(['0 runway 2x2', '1 funds 1x2', '2 waiting 1x1 removed']);
  });

  it('shows an empty page, not the default, when every saved card was removed', () => {
    const layout = mergeLayout(DEFAULTS, [gone('runway', 0)], catalog);
    expect(visibleItems(layout)).toEqual([]);
    expect(show(layout)).toEqual(['0 runway 1x1 removed']);
  });

  it('ignores a saved key the catalog does not know', () => {
    const saved = [row('runway', 0, 2, 1), row('retired-card', 1, 2, 2)];
    expect(show(mergeLayout(DEFAULTS, saved, catalog))).toEqual(['0 runway 2x1']);
    expect(mergeLayout(DEFAULTS, [row('retired-card', 0, 1, 1)], catalog)).toEqual(DEFAULTS);
  });

  it('reads a null span as the size the page gives the card, else the card default', () => {
    const smallRunway = defaultLayout([{ key: 'runway', size: s(1, 1) }], catalog);
    const saved = [
      row('runway', 0, null, null),
      row('funds', 1, null, null),
      row('income', 2, 4, null),
    ];
    const layout = mergeLayout(smallRunway, saved, catalog);
    expect(show(layout)).toEqual(['0 runway 1x1', '1 funds 1x2', '2 income 4x2']);
  });

  it('keeps a saved size inside the limits of the card', () => {
    const saved = [row('funds', 0, 4, 2), row('waiting', 1, 3, 3)];
    expect(show(mergeLayout(DEFAULTS, saved, catalog))).toEqual(['0 funds 2x2', '1 waiting 1x1']);
  });

  it('orders by the saved order, ties as given, an order it cannot read last', () => {
    const saved = [
      row('payroll', Number.NaN, 1, 1),
      row('funds', 5, 1, 1),
      row('runway', 2, 1, 1),
      row('income', 2, 1, 1),
      row('waiting', 9, 1, 1),
    ];
    const layout = mergeLayout(DEFAULTS, saved, catalog);
    expect(keys(layout)).toEqual(['runway', 'income', 'funds', 'waiting', 'payroll']);
    expect(layout.map((entry) => entry.order)).toEqual([0, 1, 2, 3, 4]);
  });

  it('keeps one row for a key: a visible one over a removed one, else the first', () => {
    const saved = [
      gone('runway', 0),
      row('runway', 3, 2, 2),
      row('waiting', 1, 1, 1),
      gone('waiting', 2),
    ];
    expect(show(mergeLayout(DEFAULTS, saved, catalog))).toEqual(['0 waiting 1x1', '1 runway 2x2']);
    const twice = [row('funds', 0, 1, 1), row('funds', 1, 2, 2)];
    expect(show(mergeLayout(DEFAULTS, twice, catalog))).toEqual(['0 funds 1x1']);
  });

  it('is empty for an empty default layout or an empty catalog', () => {
    expect(mergeLayout([], [], catalog)).toEqual([]);
    expect(mergeLayout(DEFAULTS, [row('runway', 0, 1, 1)], new Map())).toEqual([]);
  });

  it('gives back an arranged layout unchanged when it is saved and loaded again', () => {
    const arranged = removeCard(moveCard(DEFAULTS, 'funds', 0), 'waiting');
    expect(mergeLayout(DEFAULTS, arranged, catalog)).toEqual(arranged);
  });
});

describe('visibleItems and galleryKeys', () => {
  it('offers every card that is not on the page, in catalog order', () => {
    expect(galleryKeys(DEFAULTS, catalog)).toEqual(['payroll', 'grants.matches']);
    const without = removeCard(DEFAULTS, 'waiting');
    expect(galleryKeys(without, catalog)).toEqual(['waiting', 'payroll', 'grants.matches']);
    expect(galleryKeys([], catalog)).toEqual([...catalog.keys()]);
    expect(visibleItems([])).toEqual([]);
  });
});

describe('moveCard and reorderCard', () => {
  it('moves a card later or earlier and renumbers the rest', () => {
    const later = show(moveCard(DEFAULTS, 'runway', 2));
    expect(later).toEqual(['0 waiting 1x1', '1 income 2x2', '2 runway 2x2', '3 funds 1x2']);
    expect(keys(moveCard(DEFAULTS, 'funds', 0))).toEqual(['funds', 'runway', 'waiting', 'income']);
    expect(show(DEFAULTS)).toEqual(DEFAULT_LINES);
  });

  it('stops at the first and the last place', () => {
    const first = ['funds', 'runway', 'waiting', 'income'];
    expect(keys(moveCard(DEFAULTS, 'runway', 99))).toEqual([
      'waiting',
      'income',
      'funds',
      'runway',
    ]);
    expect(keys(moveCard(DEFAULTS, 'funds', -5))).toEqual(first);
    expect(keys(moveCard(DEFAULTS, 'funds', Number.NaN))).toEqual(first);
  });

  it('gives back the same layout when the card does not move', () => {
    expect(moveCard(DEFAULTS, 'runway', 0)).toBe(DEFAULTS);
    expect(moveCard(DEFAULTS, 'runway', -3)).toBe(DEFAULTS);
    expect(moveCard(DEFAULTS, 'funds', 99)).toBe(DEFAULTS);
    expect(moveCard(DEFAULTS, 'retired-card', 2)).toBe(DEFAULTS);
    expect(moveCard([], 'runway', 0)).toEqual([]);
  });

  it('counts only the cards on the page and keeps removed ones after them', () => {
    const layout = removeCard(DEFAULTS, 'waiting');
    const moved = show(moveCard(layout, 'funds', 1));
    expect(moved).toEqual(['0 runway 2x2', '1 funds 1x2', '2 income 2x2', '3 waiting 1x1 removed']);
    expect(moveCard(layout, 'waiting', 0)).toBe(layout);
  });

  it('gives a card dropped on another the place of that card', () => {
    const later = reorderCard(DEFAULTS, 'runway', 'income');
    expect(keys(later)).toEqual(['waiting', 'income', 'runway', 'funds']);
    const earlier = reorderCard(DEFAULTS, 'funds', 'waiting');
    expect(keys(earlier)).toEqual(['runway', 'funds', 'waiting', 'income']);
  });

  it('gives back the same layout for a drop on itself, on nothing or on a removed card', () => {
    const layout = removeCard(DEFAULTS, 'waiting');
    expect(reorderCard(DEFAULTS, 'funds', 'funds')).toBe(DEFAULTS);
    expect(reorderCard(DEFAULTS, 'funds', 'retired-card')).toBe(DEFAULTS);
    expect(reorderCard(layout, 'funds', 'waiting')).toBe(layout);
  });
});

describe('addCard', () => {
  it('puts a card new to the page after the others, at its default size', () => {
    const layout = addCard(DEFAULTS, 'grants.matches', catalog);
    expect(show(layout)).toEqual([...DEFAULT_LINES, '4 grants.matches 1x1']);
    expect(show(addCard([], 'payroll', catalog))).toEqual(['0 payroll 1x1']);
  });

  it('brings a removed card back at the end, at the size it had', () => {
    const removed = removeCard(resizeCard(DEFAULTS, 'runway', s(4, 2), catalog), 'runway');
    const layout = show(addCard(removed, 'runway', catalog));
    expect(layout).toEqual(['0 waiting 1x1', '1 income 2x2', '2 funds 1x2', '3 runway 4x2']);
  });

  it('numbers an added card before the removed ones', () => {
    const layout = show(addCard(removeCard(DEFAULTS, 'waiting'), 'payroll', catalog));
    const onPage = ['0 runway 2x2', '1 income 2x2', '2 funds 1x2', '3 payroll 1x1'];
    expect(layout).toEqual([...onPage, '4 waiting 1x1 removed']);
  });

  it('gives back the same layout for a card already on the page or one it does not know', () => {
    expect(addCard(DEFAULTS, 'runway', catalog)).toBe(DEFAULTS);
    expect(addCard(DEFAULTS, 'retired-card', catalog)).toBe(DEFAULTS);
  });
});

describe('removeCard', () => {
  it('takes the card off the page and keeps its row, marked removed', () => {
    const layout = show(removeCard(DEFAULTS, 'waiting'));
    expect(layout).toEqual([
      '0 runway 2x2',
      '1 income 2x2',
      '2 funds 1x2',
      '3 waiting 1x1 removed',
    ]);
  });

  it('gives back the same layout for a card that is not on the page', () => {
    const layout = removeCard(DEFAULTS, 'waiting');
    expect(removeCard(layout, 'waiting')).toBe(layout);
    expect(removeCard(DEFAULTS, 'retired-card')).toBe(DEFAULTS);
    expect(removeCard([], 'runway')).toEqual([]);
  });
});

describe('resizeCard', () => {
  it('sets the size of one card and leaves the others as they were', () => {
    const layout = resizeCard(DEFAULTS, 'runway', s(4, 1), catalog);
    expect(show(layout)).toEqual(['0 runway 4x1', ...DEFAULT_LINES.slice(1)]);
    expect(layout[1]).toBe(DEFAULTS[1]);
  });

  it('keeps the size inside the limits of the card', () => {
    expect(show(resizeCard(DEFAULTS, 'funds', s(4, 2), catalog))[3]).toBe('3 funds 2x2');
  });

  it('gives back the same layout when the size does not change', () => {
    expect(resizeCard(DEFAULTS, 'runway', s(2, 2), catalog)).toBe(DEFAULTS);
    expect(resizeCard(DEFAULTS, 'waiting', s(2, 2), catalog)).toBe(DEFAULTS);
    expect(resizeCard(DEFAULTS, 'payroll', s(1, 1), catalog)).toBe(DEFAULTS);
    expect(resizeCard(DEFAULTS, 'retired-card', s(1, 1), catalog)).toBe(DEFAULTS);
  });
});
