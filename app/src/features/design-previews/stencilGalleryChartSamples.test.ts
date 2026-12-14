import { describe, expect, it } from 'vitest';
import { CHART_VARIANTS } from '@features/widgets';
import type { ChartPlot } from '@features/widgets';
import { CHART_SAMPLE, CHART_VARIANT_SAMPLES } from './stencilGalleryChartSamples';

function sum(nums: readonly number[]): number {
  return nums.reduce((acc, n) => acc + n, 0);
}

function assertPlotInvariants(plot: ChartPlot): void {
  switch (plot.variant) {
    case 'bars': {
      expect(plot.columns).toHaveLength(6);
      expect(plot.series).toEqual(['Donations', 'Grants', 'Events']);
      for (const col of plot.columns) {
        expect(col.values).toHaveLength(3);
        expect(col.values.some((v) => v > 0)).toBe(true);
      }
      return;
    }
    case 'area': {
      expect(plot.points.length).toBeGreaterThanOrEqual(2);
      expect(plot.points.some((p) => p > 0)).toBe(true);
      expect(plot.axis?.length ?? 0).toBeGreaterThanOrEqual(2);
      return;
    }
    case 'spark': {
      expect(plot.points.length).toBeGreaterThanOrEqual(2);
      expect(plot.points.some((p) => p > 0)).toBe(true);
      return;
    }
    case 'donut': {
      expect(plot.rings.length).toBeGreaterThanOrEqual(1);
      expect(plot.rings.length).toBeLessThanOrEqual(3);
      expect(new Set(plot.rings.map((r) => r.id)).size).toBe(plot.rings.length);
      for (const ring of plot.rings) {
        expect(ring.pct).toBeGreaterThanOrEqual(0);
        expect(ring.pct).toBeLessThanOrEqual(100);
        expect(ring.label.length).toBeGreaterThan(0);
        expect(ring.display.length).toBeGreaterThan(0);
      }
      return;
    }
    case 'meters': {
      expect(plot.rows.length).toBeGreaterThan(0);
      expect(new Set(plot.rows.map((r) => r.id)).size).toBe(plot.rows.length);
      for (const row of plot.rows) {
        expect(row.max).toBeGreaterThan(0);
        expect(row.value).toBeGreaterThanOrEqual(0);
        expect(row.value).toBeLessThanOrEqual(row.max);
        expect(row.label.length).toBeGreaterThan(0);
        expect(row.display.length).toBeGreaterThan(0);
      }
      return;
    }
    case 'strip': {
      expect(plot.parts.length).toBeGreaterThan(0);
      expect(new Set(plot.parts.map((p) => p.id)).size).toBe(plot.parts.length);
      for (const part of plot.parts) {
        expect(part.value).toBeGreaterThan(0);
      }
      expect(sum(plot.parts.map((p) => p.value))).toBe(100);
      return;
    }
    case 'sankey': {
      const { src, mid, dst, a, b } = plot.flow;
      expect(src.length).toBeGreaterThan(0);
      expect(mid.length).toBeGreaterThan(0);
      expect(dst.length).toBeGreaterThan(0);
      for (const [, value] of src) {
        expect(value).toBeGreaterThan(0);
      }
      for (const [from, to, value] of a) {
        expect(from).toBeGreaterThanOrEqual(0);
        expect(from).toBeLessThan(src.length);
        expect(to).toBeGreaterThanOrEqual(0);
        expect(to).toBeLessThan(mid.length);
        expect(value).toBeGreaterThan(0);
      }
      for (const [from, to, value] of b) {
        expect(from).toBeGreaterThanOrEqual(0);
        expect(from).toBeLessThan(mid.length);
        expect(to).toBeGreaterThanOrEqual(0);
        expect(to).toBeLessThan(dst.length);
        expect(value).toBeGreaterThan(0);
      }
      const srcTotal = sum(src.map(([, v]) => v));
      expect(srcTotal).toBe(34);
      expect(sum(mid.map(([, v]) => v))).toBe(srcTotal);
      expect(sum(dst.map(([, v]) => v))).toBe(srcTotal);
      expect(sum(a.map(([, , v]) => v))).toBe(srcTotal);
      expect(sum(b.map(([, , v]) => v))).toBe(srcTotal);
      return;
    }
    case 'gantt': {
      expect(plot.lanes).toHaveLength(3);
      expect(new Set(plot.lanes.map((lane) => lane.id)).size).toBe(3);
      for (const lane of plot.lanes) {
        expect(lane.startPct).toBeGreaterThanOrEqual(0);
        expect(lane.widthPct).toBeGreaterThan(0);
        expect(lane.widthPct).toBeLessThanOrEqual(100);
        expect(['s1', 's2', 's3', 's4']).toContain(lane.tone);
      }
      expect(plot.lanes.some((lane) => lane.warn === true && lane.id === 'coats')).toBe(true);
      expect(plot.axis).toEqual(['Today', 'Mar', 'Jun']);
      expect(plot.todayPct).toBe(0);
      return;
    }
  }
}

describe('CHART_SAMPLE', () => {
  it('defines gallery metadata and valid ready bars model', () => {
    expect(CHART_SAMPLE.title).toBe('Income');
    expect(CHART_SAMPLE.page).toBe('finances');
    expect(CHART_SAMPLE.purpose.length).toBeGreaterThan(0);
    expect(CHART_SAMPLE.icon).toBeTruthy();

    const { ready } = CHART_SAMPLE;
    expect(ready.headline.display).toBe('$32,400');
    expect(ready.headline.zero).toBeFalsy();
    expect(ready.status?.tone).toBe('ok');
    expect(ready.action?.label.length).toBeGreaterThan(0);
    expect(ready.plotLabel.length).toBeGreaterThan(0);
    expect(ready.zeroLine.length).toBeGreaterThan(0);
    assertPlotInvariants(ready.plot);
  });

  it('maps zero columns to single zero values while preserving month labels', () => {
    const { zero } = CHART_SAMPLE;
    expect(zero.headline).toEqual({ display: '$0', zero: true });
    expect(zero.plotLabel).toBe(CHART_SAMPLE.ready.plotLabel);
    expect(zero.zeroLine).toBe(CHART_SAMPLE.ready.zeroLine);
    expect(zero.plot.variant).toBe('bars');
    if (zero.plot.variant === 'bars') {
      expect(zero.plot.columns.map((c) => c.label)).toEqual([
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
      ]);
      for (const col of zero.plot.columns) {
        expect(col.values).toEqual([0]);
      }
    }
  });
});

describe('CHART_VARIANT_SAMPLES', () => {
  it('provides one ready model for each of the 8 chart variants', () => {
    expect(Object.keys(CHART_VARIANT_SAMPLES).sort()).toEqual([...CHART_VARIANTS].sort());
    expect(CHART_VARIANT_SAMPLES.bars).toBe(CHART_SAMPLE.ready);

    for (const variant of CHART_VARIANTS) {
      const model = CHART_VARIANT_SAMPLES[variant];
      expect(model.plot.variant).toBe(variant);
      expect(model.headline.display.length).toBeGreaterThan(0);
      expect(model.headline.zero).toBeFalsy();
      expect(model.plotLabel.length).toBeGreaterThan(0);
      expect(model.zeroLine.length).toBeGreaterThan(0);
      assertPlotInvariants(model.plot);
    }
  });
});
