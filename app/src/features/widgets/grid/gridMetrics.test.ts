import { describe, expect, it } from 'vitest';
import { cardSize as s } from './cardSizes';
import { cardBox, columnCount, columnWidth, nearestPreset, stretchBox } from './gridMetrics';
import type { CardSizes, GridBox } from './gridMetrics';
import type { CardSize } from './gridTypes';

const sizes = (min: CardSize, max: CardSize, presets: CardSize[]): CardSizes => ({
  minSize: min,
  maxSize: max,
  presets,
});
const runway = sizes(s(1, 1), s(4, 2), [s(1, 1), s(2, 1), s(2, 2), s(4, 2)]);
const today = sizes(s(1, 1), s(2, 2), [s(1, 1), s(1, 2), s(2, 2)]);
const waiting = sizes(s(1, 1), s(1, 1), [s(1, 1)]);

/** A desk: four columns of 310.5px, so one step across is 324.5px. One step down is 186px. */
const DESK: GridBox = { width: 1284, columns: 4 };
const ACROSS = 324.5;
const DOWN = 186;
const PHONE: GridBox = { width: 390, columns: 1 };

describe('columnCount', () => {
  it.each([
    [1920, 5],
    [1580, 5],
    [1579, 4],
    [1284, 4],
    [940, 4],
    [939, 3],
    [700, 3],
    [699, 2],
    [460, 2],
    [459, 1],
    [0, 1],
    [-200, 1],
    [Number.NaN, 1],
  ])('gives a grid %dpx wide %d columns', (width, columns) => {
    expect(columnCount(width)).toBe(columns);
  });
});

describe('columnWidth', () => {
  it('shares the width left after the gaps between the columns', () => {
    expect(columnWidth(1284, 4)).toBe(310.5);
    expect(columnWidth(800, 3)).toBeCloseTo(257.33, 2);
    expect(columnWidth(390, 1)).toBe(390);
  });

  it('is never negative, and reads a bad column count as one column', () => {
    expect(columnWidth(0, 4)).toBe(0);
    expect(columnWidth(Number.NaN, 2)).toBe(0);
    expect(columnWidth(500, 0)).toBe(500);
    expect(columnWidth(500, Number.NaN)).toBe(500);
  });
});

describe('stretchBox', () => {
  it('follows the pointer pixel for pixel from the box the card is drawn at', () => {
    expect(stretchBox(s(1, 1), { dx: 0, dy: 0 }, DESK, runway)).toEqual({
      width: 310.5,
      height: 172,
    });
    expect(stretchBox(s(1, 1), { dx: 37, dy: 12.5 }, DESK, runway)).toEqual({
      width: 347.5,
      height: 184.5,
    });
    expect(stretchBox(s(2, 2), { dx: -100, dy: -50 }, DESK, runway)).toEqual({
      width: 535,
      height: 308,
    });
  });

  it('stops at the smallest and the largest box the card can take on this grid', () => {
    expect(stretchBox(s(1, 1), { dx: 5000, dy: 5000 }, DESK, runway)).toEqual({
      width: 1284,
      height: 358,
    });
    expect(stretchBox(s(2, 2), { dx: -5000, dy: -5000 }, DESK, runway)).toEqual({
      width: 310.5,
      height: 172,
    });
    expect(stretchBox(s(1, 1), { dx: 5000, dy: 0 }, PHONE, runway)).toEqual({
      width: 390,
      height: 172,
    });
    const still = { dx: Number.NaN, dy: Number.NaN };
    expect(stretchBox(s(1, 1), still, DESK, runway)).toEqual({ width: 310.5, height: 172 });
  });
});

describe('nearestPreset', () => {
  const pull = (start: CardSize, dx: number, dy: number, grid = DESK, card = runway) =>
    nearestPreset(stretchBox(start, { dx, dy }, grid, card), start, card, grid);

  it('lands on the one of the sizes a card has that is nearest the box it was pulled to', () => {
    expect(pull(s(1, 1), ACROSS, 0)).toEqual(s(2, 1));
    expect(pull(s(1, 1), ACROSS, DOWN)).toEqual(s(2, 2));
    expect(pull(s(1, 1), 3 * ACROSS, DOWN)).toEqual(s(4, 2));
    expect(pull(s(2, 2), -ACROSS, -DOWN)).toEqual(s(1, 1));
    expect(pull(s(2, 2), -ACROSS, 0, DESK, today)).toEqual(s(1, 2));
  });

  it('never lands between sizes: three columns wide is not a size this card has', () => {
    expect(pull(s(1, 1), 2 * ACROSS, 0)).toEqual(s(2, 1));
    expect(pull(s(1, 1), 2 * ACROSS, DOWN)).toEqual(s(2, 2));
    expect(pull(s(1, 1), 2.6 * ACROSS, DOWN)).toEqual(s(4, 2));
  });

  it('moves on only once the pull is nearer the next size than the one it has', () => {
    const start = s(1, 1);
    expect(pull(start, 162, 0)).toBe(start);
    expect(pull(start, 163, 0)).toEqual(s(2, 1));
  });

  it('gives back the size it was given when the pull changes nothing', () => {
    const start = s(2, 2);
    expect(pull(start, 100, 50)).toBe(start);
    const fixed = s(1, 1);
    expect(pull(fixed, 5000, 5000, DESK, waiting)).toBe(fixed);
    const nowhere = { width: Number.NaN, height: Number.NaN };
    expect(nearestPreset(nowhere, start, runway, DESK)).toBe(start);
  });

  it('counts sizes that draw the same on a narrow grid once, and keeps the saved width where it can', () => {
    // On one column 1x1 and 2x1 draw the same, as do 2x2 and 4x2.
    expect(pull(s(4, 2), 0, -DOWN, PHONE)).toEqual(s(2, 1));
    expect(pull(s(1, 1), 0, DOWN, PHONE)).toEqual(s(2, 2));
    const wide = s(4, 2);
    expect(pull(wide, 5000, 0, PHONE)).toBe(wide);
    expect(pull(s(2, 2), 2000, 0, { width: 800, columns: 3 })).toEqual(s(4, 2));
  });
});

describe('cardBox', () => {
  it('gives the room a card takes: its cells and the gaps between them', () => {
    expect(cardBox(s(1, 1), DESK)).toEqual({ width: 310.5, height: 172 });
    expect(cardBox(s(2, 2), DESK)).toEqual({ width: 635, height: 358 });
    expect(cardBox(s(4, 2), DESK)).toEqual({ width: 1284, height: 358 });
    expect(cardBox(s(1, 2), PHONE)).toEqual({ width: 390, height: 358 });
    expect(cardBox(s(2, 2), { width: 2000, columns: 5, rowHeight: 261, gap: 17 })).toEqual({
      width: 789.8,
      height: 539,
    });
  });
});
