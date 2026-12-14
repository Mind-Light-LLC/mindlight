import { describe, expect, it } from 'vitest';
import type { CardGiving } from '../../data/DonorCardData';
import { GIFT_ROW_CAP, SHORT_READ } from './faces';
import { GIFT_SIZE_LABELS, countBySize, giftSizesFace, sizeOf } from './giftSizes';

/** This year's gifts, smallest first, as the provider holds them. */
const AMOUNTS = [0, 25, 99.99, 100, 250, 999.5, 1000, 5000];

function giving(over: Partial<CardGiving['thisYear']> = {}, countedGifts = 12): CardGiving {
  return {
    year: 2026,
    set: { donors: [], excludedGifts: 0, countedGifts },
    retention: { years: [], transitions: 0, totalGifts: countedGifts },
    thisYear: { year: 2026, amounts: AMOUNTS, average: 934.31, median: 175, months: [], ...over },
    lybunt: [],
  };
}

describe('sizeOf and countBySize', () => {
  it('cuts at $100 and $1,000, so $99.99 is small and $999.50 is not yet major', () => {
    expect(GIFT_SIZE_LABELS).toEqual(['Under $100', '$100 to $999', '$1,000 and up']);
    expect([0, 99.99, 100, 999.5, 1000, 25000].map(sizeOf)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(sizeOf(Number.NaN)).toBe(0);
  });

  it('counts every gift once, so the sizes add up to the gifts', () => {
    const counts = countBySize(AMOUNTS);
    expect(counts).toEqual([3, 3, 2]);
    expect(counts.reduce((sum, n) => sum + n, 0)).toBe(AMOUNTS.length);
    expect(countBySize([])).toEqual([0, 0, 0]);
  });
});

describe('giftSizesFace', () => {
  it('draws the median gift at 1x1, labeled with its dates', () => {
    expect(giftSizesFace(giving(), '1x1')).toEqual({
      state: 'ready',
      value: 175,
      format: 'money',
      line: 'median gift in 2026, January 1 through today',
      caveat: null,
      stats: [],
      bars: null,
      notes: [],
    });
  });

  it('lays the three sizes out as rows, each against the largest count', () => {
    expect(giftSizesFace(giving(), 'wide').bars).toEqual({
      label: 'Gifts by size',
      kind: 'rows',
      format: 'count',
      items: [
        { label: 'Under $100', value: 3, share: 1 },
        { label: '$100 to $999', value: 3, share: 1 },
        { label: '$1,000 and up', value: 2, share: 2 / 3 },
      ],
    });
    expect(giftSizesFace(giving(), 'wide').notes).toEqual([]);
  });

  it('adds the count and the average when tall, and names a gift with no amount', () => {
    const face = giftSizesFace(giving(), 'tall');
    expect(face.stats).toEqual([
      { value: 8, format: 'count', label: 'gifts' },
      { value: 934.31, format: 'money', label: 'average gift' },
    ]);
    expect(face.notes).toEqual(['1 gift has no amount recorded, counted under $100.']);
    const priced = giftSizesFace(giving({ amounts: [150, 2000] }), 'large');
    expect(priced.notes).toEqual([]);
    expect(priced.bars?.items.map((bar) => bar.value)).toEqual([0, 1, 1]);
  });

  it('holds no number with no gift on record, or none since January 1', () => {
    expect(giftSizesFace(giving({}, 0), 'tall')).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded yet, so there are no sizes to show.',
    });
    const quiet = giving({ amounts: [], average: null, median: null });
    expect(giftSizesFace(quiet, 'tall')).toMatchObject({
      state: 'empty',
      value: null,
      line: 'No gifts are recorded since January 1, 2026, so there are no sizes yet.',
    });
  });

  it('carries the caveat at every size when the read may have stopped short', () => {
    const short = giving({}, GIFT_ROW_CAP);
    for (const size of ['1x1', 'wide', 'tall', 'large'] as const) {
      expect(giftSizesFace(short, size).caveat).toBe(SHORT_READ);
    }
    expect(giftSizesFace(short, 'large').notes).toHaveLength(2);
  });
});
