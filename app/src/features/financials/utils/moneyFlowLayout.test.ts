import { describe, expect, it } from 'vitest';

import { layoutMoneyFlow, ribbonPath, type FlowGeometry } from './moneyFlowLayout';
import { buildMoneyFlow, type MoneyFlowInflow, type MoneyFlowOutflow } from './moneyFlowModel';

const OPTS = { height: 300, gap: 8 };

const gift = (over: Partial<MoneyFlowInflow> = {}): MoneyFlowInflow => ({
  channelKey: 'individual',
  channelLabel: 'Individual giving',
  restriction: 'unrestricted',
  amountUsd: 100,
  ...over,
});

const spend = (over: Partial<MoneyFlowOutflow> = {}): MoneyFlowOutflow => ({
  restriction: 'unrestricted',
  fn: 'program',
  amountUsd: 100,
  ...over,
});

/** The realistic shape: four channels, three restrictions, three functions. */
const realistic = () =>
  buildMoneyFlow({
    inflows: [
      gift({
        channelKey: 'grants',
        channelLabel: 'Grants',
        restriction: 'restricted',
        amountUsd: 412,
      }),
      gift({ restriction: 'restricted', amountUsd: 46 }),
      gift({ amountUsd: 140 }),
      gift({ channelKey: 'events', channelLabel: 'Events', amountUsd: 54 }),
      gift({
        channelKey: 'events',
        channelLabel: 'Events',
        restriction: 'board_designated',
        amountUsd: 40,
      }),
      gift({ channelKey: 'earned', channelLabel: 'Earned revenue', amountUsd: 51 }),
    ],
    outflows: [
      spend({ restriction: 'restricted', amountUsd: 371 }),
      spend({ amountUsd: 50 }),
      spend({ fn: 'management', amountUsd: 98 }),
      spend({ fn: 'fundraising', amountUsd: 71 }),
    ],
    balancesKnown: true,
  });

const bandsOf = (geo: FlowGeometry, column: string) => geo.bands.filter((b) => b.column === column);

describe('layoutMoneyFlow', () => {
  it('returns nothing to draw for every non-ready state', () => {
    for (const balancesKnown of [true, false]) {
      const geo = layoutMoneyFlow(
        buildMoneyFlow({ inflows: [], outflows: [], balancesKnown }),
        OPTS,
      );
      expect(geo.bands).toHaveLength(0);
      expect(geo.ribbons).toHaveLength(0);
      expect(geo.scale).toBe(0);
    }
  });

  it('uses ONE scale, so a ribbon means the same amount in every column', () => {
    const geo = layoutMoneyFlow(realistic(), OPTS);
    expect(geo.scale).toBeGreaterThan(0);

    for (const band of geo.bands) {
      expect(band.h).toBeCloseTo(band.amountUsd * geo.scale, 6);
    }
    for (const ribbon of geo.ribbons) {
      expect(ribbon.h1).toBeCloseTo(ribbon.amountUsd * geo.scale, 6);
      // Both ends of a ribbon are the same thickness. If they differed, the two
      // halves of the diagram would be on different scales.
      expect(ribbon.h2).toBeCloseTo(ribbon.h1, 9);
    }
  });

  it('tiles every band exactly: no gap, no overlap, nothing lost', () => {
    const geo = layoutMoneyFlow(realistic(), OPTS);

    const check = (bandKey: string, column: string, edges: Array<{ y: number; h: number }>) => {
      const band = geo.bands.find((b) => b.key === bandKey && b.column === column);
      expect(band, `${column}/${bandKey}`).toBeDefined();
      if (!band || edges.length === 0) return;
      const sorted = [...edges].sort((a, b) => a.y - b.y);
      // Starts at the band's top edge.
      expect(sorted[0].y, `${column}/${bandKey} top`).toBeCloseTo(band.y, 6);
      // Each ribbon begins exactly where the previous one ended.
      for (let i = 1; i < sorted.length; i += 1) {
        expect(sorted[i].y, `${column}/${bandKey} seam ${i}`).toBeCloseTo(
          sorted[i - 1].y + sorted[i - 1].h,
          6,
        );
      }
      const last = sorted.at(-1)!;
      expect(last.y + last.h, `${column}/${bandKey} bottom`).toBeCloseTo(band.y + band.h, 6);
    };

    const fundKeys = bandsOf(geo, 'funds').map((b) => b.key);

    for (const band of bandsOf(geo, 'sources')) {
      check(
        band.key,
        'sources',
        geo.ribbons
          .filter((r) => r.fromKey === band.key && fundKeys.includes(r.toKey))
          .map((r) => ({ y: r.y1, h: r.h1 })),
      );
    }

    for (const band of bandsOf(geo, 'funds')) {
      // Both faces of the middle column must tile: inflow on the left edge and
      // outflow on the right edge of the same band.
      check(
        band.key,
        'funds',
        geo.ribbons.filter((r) => r.toKey === band.key).map((r) => ({ y: r.y2, h: r.h2 })),
      );
      check(
        band.key,
        'funds',
        geo.ribbons.filter((r) => r.fromKey === band.key).map((r) => ({ y: r.y1, h: r.h1 })),
      );
    }

    for (const band of bandsOf(geo, 'uses')) {
      check(
        band.key,
        'uses',
        geo.ribbons
          .filter((r) => r.toKey === band.key && fundKeys.includes(r.fromKey))
          .map((r) => ({ y: r.y2, h: r.h2 })),
      );
    }
  });

  it('centres each column and keeps every band inside the frame', () => {
    const geo = layoutMoneyFlow(realistic(), OPTS);

    for (const column of ['sources', 'funds', 'uses']) {
      const bands = bandsOf(geo, column);
      expect(bands.length).toBeGreaterThan(0);
      const top = bands[0].y;
      const bottom = bands.at(-1)!.y + bands.at(-1)!.h;
      expect(top).toBeGreaterThanOrEqual(-1e-6);
      expect(bottom).toBeLessThanOrEqual(OPTS.height + 1e-6);
      // Centred: the space above equals the space below.
      expect(top).toBeCloseTo(OPTS.height - bottom, 6);
    }
  });

  it('is stable: the same model lays out identically twice', () => {
    expect(layoutMoneyFlow(realistic(), OPTS)).toEqual(layoutMoneyFlow(realistic(), OPTS));
  });

  it('refuses to draw when the gaps alone would exceed the frame', () => {
    const geo = layoutMoneyFlow(realistic(), { height: 10, gap: 40 });
    expect(geo.bands).toHaveLength(0);
  });
});

describe('ribbonPath', () => {
  it('closes, and starts and ends on the two faces it connects', () => {
    const d = ribbonPath(
      { fromKey: 'a', toKey: 'b', amountUsd: 1, y1: 10, h1: 4, y2: 20, h2: 4 },
      0,
      100,
    );
    expect(d.startsWith('M 0 10')).toBe(true);
    expect(d).toContain('L 100 24');
    expect(d.endsWith('Z')).toBe(true);
    // Control points at the midpoint keep the curve from bulging past its ends.
    expect(d).toContain('C 50 10, 50 20, 100 20');
  });
});
