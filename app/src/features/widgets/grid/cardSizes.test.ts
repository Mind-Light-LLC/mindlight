import { describe, expect, it } from 'vitest';
import {
  cardSize as s,
  clampCardSize,
  defineCard,
  nextPresetSize,
  sameSize,
  sizeClass,
} from './cardSizes';
import type { CardSpec } from './cardSizes';
import type { CardGroup, CardPage } from './gridTypes';

const card = (key: string, page: CardPage, size: CardSpec['size']) =>
  defineCard({ key, title: key, page, group: 'money-totals', size });
const UP_TO_4X2 = [s(1, 1), s(2, 1), s(2, 2), s(4, 2)];
const WIDE_UP = [s(2, 1), s(2, 2), s(4, 2)];
const TALL_LAST = [s(1, 1), s(2, 1), s(2, 2), s(1, 2)];
const runway = card('runway', 'finances', { min: s(1, 1), max: s(4, 2), presets: UP_TO_4X2 });
const waiting = card('waiting', 'finances', 'fixed');
const awards = card('awards', 'grants', { min: s(2, 1), max: s(4, 2), presets: WIDE_UP });
const today = card('today', 'donors', { min: s(1, 1), max: s(2, 2), presets: TALL_LAST });
const week = card('week', 'home', { min: s(2, 1), max: s(4, 1), presets: [s(2, 1), s(4, 1)] });

describe('cardSize and sameSize', () => {
  it('makes a size of whole cells, never less than one', () => {
    expect(s(2, 1)).toEqual({ colSpan: 2, rowSpan: 1 });
    expect(s(2.4, 0)).toEqual({ colSpan: 2, rowSpan: 1 });
    expect(s(Number.NaN, Number.POSITIVE_INFINITY)).toEqual({ colSpan: 1, rowSpan: 1 });
  });

  it('compares both spans', () => {
    expect(sameSize(s(2, 1), s(2, 1))).toBe(true);
    expect(sameSize(s(2, 1), s(1, 2))).toBe(false);
    expect(sameSize(s(2, 1), s(2, 2))).toBe(false);
  });
});

describe('sizeClass', () => {
  it.each([
    [s(1, 1), '1x1'],
    [s(2, 1), 'wide'],
    [s(4, 1), 'wide'],
    [s(1, 2), 'tall'],
    [s(2, 2), 'large'],
    [s(3, 2), 'large'],
    [s(4, 2), 'large'],
  ])('draws %o as %s', (size, expected) => {
    expect(sizeClass(size)).toBe(expected);
  });
});

describe('clampCardSize', () => {
  it('leaves a size inside the limits alone', () => {
    expect(clampCardSize(s(2, 2), runway)).toEqual(s(2, 2));
  });

  it('raises a size below the smallest and lowers one above the largest', () => {
    expect(clampCardSize(s(1, 1), awards)).toEqual(s(2, 1));
    expect(clampCardSize(s(4, 2), today)).toEqual(s(2, 2));
    expect(clampCardSize(s(1, 3), runway)).toEqual(s(1, 2));
    expect(clampCardSize(s(3, 2), waiting)).toEqual(s(1, 1));
  });

  it('cuts a card wider than the grid to the column count and never cuts rows', () => {
    expect(clampCardSize(s(4, 2), runway, 3)).toEqual(s(3, 2));
    expect(clampCardSize(s(4, 2), runway, 2)).toEqual(s(2, 2));
    expect(clampCardSize(s(4, 2), runway, 1)).toEqual(s(1, 2));
  });

  it('lets the grid win over a card that is at least two columns wide', () => {
    expect(clampCardSize(s(2, 1), awards, 1)).toEqual(s(1, 1));
    expect(clampCardSize(s(4, 1), week, 1)).toEqual(s(1, 1));
  });

  it('reads a size or a column count that is not a whole number as the nearest one', () => {
    expect(clampCardSize({ colSpan: Number.NaN, rowSpan: 1.6 }, runway)).toEqual(s(1, 2));
    expect(clampCardSize(s(4, 2), runway, 0)).toEqual(s(1, 2));
    expect(clampCardSize(s(4, 2), runway, Number.NaN)).toEqual(s(1, 2));
  });
});

describe('nextPresetSize', () => {
  it('cycles the presets in the order written and wraps round', () => {
    expect(nextPresetSize(runway, s(1, 1))).toEqual(s(2, 1));
    expect(nextPresetSize(runway, s(2, 1))).toEqual(s(2, 2));
    expect(nextPresetSize(runway, s(2, 2))).toEqual(s(4, 2));
    expect(nextPresetSize(runway, s(4, 2))).toEqual(s(1, 1));
    expect(nextPresetSize(today, s(2, 2))).toEqual(s(1, 2));
    expect(nextPresetSize(today, s(1, 2))).toEqual(s(1, 1));
  });

  it('starts from the first preset when the size is not a preset', () => {
    expect(nextPresetSize(runway, s(3, 1))).toEqual(s(1, 1));
  });

  it('gives a fixed card back the size it has', () => {
    const current = s(1, 1);
    expect(nextPresetSize(waiting, current)).toBe(current);
  });

  it('skips a preset that would draw the same on a narrower grid', () => {
    expect(nextPresetSize(runway, s(2, 2), 2)).toEqual(s(1, 1));
    expect(nextPresetSize(runway, s(2, 2), 3)).toEqual(s(4, 2));
  });

  it('still changes the card on one column, where only the height shows', () => {
    expect(nextPresetSize(runway, s(1, 1), 1)).toEqual(s(2, 2));
    expect(nextPresetSize(runway, s(2, 2), 1)).toEqual(s(1, 1));
    expect(nextPresetSize(awards, s(2, 1), 1)).toEqual(s(2, 2));
    expect(nextPresetSize(awards, s(2, 2), 1)).toEqual(s(2, 1));
  });

  it('gives back the size it has when every preset draws the same', () => {
    const current = s(2, 1);
    expect(nextPresetSize(week, current, 1)).toBe(current);
  });
});

describe('defineCard', () => {
  it('makes a fixed card one cell with nothing to cycle', () => {
    const spec = { key: 'up-next', title: 'Up next', page: 'finances', group: 'grants' } as const;
    expect(defineCard({ ...spec, size: 'fixed' })).toEqual({
      ...spec,
      hasSummaryFace: false,
      fixed: true,
      minSize: s(1, 1),
      maxSize: s(1, 1),
      defaultSize: s(1, 1),
      presets: [s(1, 1)],
    });
  });

  it('keeps the limits, the presets in the order written and a default size', () => {
    const range = { min: s(2, 1), max: s(4, 2), presets: WIDE_UP, defaultSize: s(2, 2) };
    const sized = card('awards', 'grants', range);
    expect(sized.fixed).toBe(false);
    expect([sized.minSize, sized.maxSize, sized.defaultSize]).toEqual([s(2, 1), s(4, 2), s(2, 2)]);
    expect(sized.presets).toEqual(WIDE_UP);
    expect(today.presets).toEqual(TALL_LAST);
  });

  it('comes in at the first preset when no default size is written', () => {
    expect(runway.defaultSize).toEqual(s(1, 1));
    expect(week.defaultSize).toEqual(s(2, 1));
  });

  it('cycles the smallest then the largest size when no presets are written', () => {
    const funds = card('funds', 'finances', { min: s(1, 1), max: s(2, 2) });
    expect(funds.presets).toEqual([s(1, 1), s(2, 2)]);
    expect(funds.defaultSize).toEqual(s(1, 1));
  });

  it('drops a preset outside the limits and a repeated one', () => {
    const presets = [s(2, 2), s(1, 2), s(2, 1), s(2, 2)];
    const since = card('since', 'home', { min: s(1, 2), max: s(2, 2), presets });
    expect(since.presets).toEqual([s(2, 2), s(1, 2)]);
    expect(since.defaultSize).toEqual(s(2, 2));
    const none = card('retention', 'donors', { min: s(1, 1), max: s(2, 1), presets: [s(2, 2)] });
    expect(none.presets).toEqual([s(1, 1), s(2, 1)]);
  });

  it('never lets the largest size fall below the smallest, or the default leave the limits', () => {
    const library = card('library', 'grants', { min: s(2, 2), max: s(1, 1), defaultSize: s(4, 1) });
    expect(library.maxSize).toEqual(s(2, 2));
    expect(library.fixed).toBe(true);
    expect(library.defaultSize).toEqual(s(2, 2));
  });

  it('refuses a key the saved layout would refuse', () => {
    for (const key of ['', 'Up-next', 'upNext', '9lives', 'up next', `a${'b'.repeat(80)}`]) {
      expect(() => card(key, 'home', 'fixed')).toThrow(/must match/);
    }
    for (const key of ['up-next', 'campaigns.case-builder', `a${'b'.repeat(79)}`]) {
      expect(card(key, 'home', 'fixed').key).toBe(key);
    }
  });

  it('carries the group, and a summary face only when one is written', () => {
    const spec = { key: 'runway', title: 'Runway', page: 'finances', size: 'fixed' } as const;
    const donors = defineCard({ ...spec, group: 'donor-detail', hasSummaryFace: true });
    expect([donors.group, donors.hasSummaryFace]).toEqual(['donor-detail', true]);
    expect(runway.hasSummaryFace).toBe(false);
    expect(() => defineCard({ ...spec, group: 'money' as CardGroup })).toThrow(/card groups/);
  });
});
