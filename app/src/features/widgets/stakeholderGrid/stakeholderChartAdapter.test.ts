import { describe, expect, it } from 'vitest';
import { STAKEHOLDER_CARD_CATALOG } from '@api';
import {
  adaptChartPlotFromPayload,
  adaptLegacyChartPlot,
  chartTestIdForPlot,
} from './stakeholderChartAdapter';
import { EMPTY_STAKEHOLDER_BUNDLE, deriveStakeholderCardData } from './stakeholderCardProjections';
import type { StakeholderChartPlotPayload } from './stakeholderStencilModels';

describe('stakeholderChartAdapter', () => {
  it('adapts all 8 StakeholderChartPlotPayload variants to ChartPlot', () => {
    const plots: StakeholderChartPlotPayload[] = [
      { variant: 'bars', columns: [{ label: 'Q1', values: [10, 5] }], series: ['A', 'B'] },
      { variant: 'area', points: [10, 20, 30], axis: ['Q1', 'Q2', 'Q3'] },
      { variant: 'spark', points: [5, 7, 9] },
      {
        variant: 'strip',
        parts: [{ id: 'p1', label: 'Program', display: '84%', value: 84 }],
      },
      {
        variant: 'donut',
        rings: [{ id: 'r1', label: 'Available', display: '$50K', pct: 60 }],
      },
      {
        variant: 'meters',
        rows: [{ id: 'm1', label: 'Food', display: '$160 / $200', value: 160, max: 200 }],
      },
      {
        variant: 'sankey',
        flow: {
          src: [['Pool', 100]],
          mid: [['Partners', 100]],
          dst: [['Outcomes', 100]],
          a: [[0, 0, 100]],
          b: [[0, 0, 100]],
        },
      },
      {
        variant: 'gantt',
        lanes: [
          {
            id: 'g1',
            label: 'Grant A',
            sublabel: 'Q1-Q2',
            startPct: 10,
            widthPct: 50,
            tone: 's1',
            amountLabel: '$50K',
          },
        ],
        axis: ['Q1', 'Q2', 'Q4'],
        todayPct: 40,
      },
    ];

    const adapted = plots.map(adaptChartPlotFromPayload);
    expect(adapted.map((p) => p.variant)).toEqual([
      'bars',
      'area',
      'spark',
      'strip',
      'donut',
      'meters',
      'sankey',
      'gantt',
    ]);
  });

  it('adapts legacy StakeholderCardChartSpec kinds and preserves legacy testids', () => {
    const card = STAKEHOLDER_CARD_CATALOG.corporate.primaryRooms[1].cards[0];
    const base = deriveStakeholderCardData(card, EMPTY_STAKEHOLDER_BUNDLE);

    expect(
      adaptLegacyChartPlot({
        kind: 'donut',
        ariaLabel: 'Pool',
        slices: [
          { label: 'A', value: 75, displayValue: '$75' },
          { label: 'B', value: 25, displayValue: '$25' },
        ],
      }),
    ).toMatchObject({ variant: 'donut', rings: [{ pct: 75 }, { pct: 25 }] });

    expect(
      adaptLegacyChartPlot({
        kind: 'bars',
        ariaLabel: 'Bars',
        groups: [{ label: 'Q1', primary: 10, secondary: 4 }],
      }),
    ).toEqual({ variant: 'bars', columns: [{ label: 'Q1', values: [10, 4] }] });

    expect(
      adaptLegacyChartPlot({
        kind: 'sparkline',
        ariaLabel: 'Trend',
        points: [1, 2, 3],
      }),
    ).toEqual({ variant: 'area', points: [1, 2, 3] });

    expect(
      adaptLegacyChartPlot({
        kind: 'allocation',
        items: [{ label: 'Cap', current: 2, max: 5, formatted: '2 / 5' }],
      }),
    ).toEqual({
      variant: 'meters',
      rows: [{ id: 'alloc-0', label: 'Cap', display: '2 / 5', value: 2, max: 5 }],
    });

    expect(
      chartTestIdForPlot({
        ...base,
        chart: { kind: 'donut', ariaLabel: 'Pool', slices: [] },
      }),
    ).toBe('stakeholder-donut-chart');

    expect(
      chartTestIdForPlot({
        ...base,
        stencilPayload: {
          kind: 'chart',
          headline: { display: '100%' },
          plot: { variant: 'gantt', lanes: [], axis: ['Q1', 'Q2', 'Q3'] },
          plotLabel: 'Timeline',
          zeroLine: 'None',
        },
      }),
    ).toBe('stakeholder-gantt-chart');
  });

  it('redacts dynamic labels across all 8 chart variants and 4 legacy kinds in summary mode', () => {
    const canary = 'Alice Johnson';
    const plots: StakeholderChartPlotPayload[] = [
      { variant: 'bars', columns: [{ label: canary, values: [10, 5] }], series: [canary, 'Limit'] },
      { variant: 'area', points: [10, 20, 30], axis: [canary, 'Q2', 'Q3'] },
      { variant: 'spark', points: [5, 7, 9] },
      {
        variant: 'strip',
        parts: [{ id: 'p1', label: canary, display: '84%', value: 84 }],
      },
      {
        variant: 'donut',
        rings: [{ id: 'r1', label: canary, display: '$50K', pct: 60 }],
      },
      {
        variant: 'meters',
        rows: [{ id: 'm1', label: canary, display: '$160 / $200', value: 160, max: 200 }],
      },
      {
        variant: 'sankey',
        flow: {
          src: [[canary, 100]],
          mid: [[`${canary} Mid`, 100]],
          dst: [[`${canary} Dst`, 100]],
          a: [[0, 0, 100]],
          b: [[0, 0, 100]],
          colors: { [canary]: 'var(--wg-s1)' },
        },
      },
      {
        variant: 'gantt',
        lanes: [
          {
            id: 'g1',
            label: canary,
            sublabel: `${canary} Sub`,
            startPct: 10,
            widthPct: 50,
            tone: 's1',
            amountLabel: '$50K',
          },
        ],
        axis: [canary, 'Q2', 'Q4'],
        todayPct: 40,
      },
    ];

    const summaryPlots = plots.map((p) => adaptChartPlotFromPayload(p, true));
    expect(JSON.stringify(summaryPlots)).not.toContain(canary);
    expect(summaryPlots[0]).toEqual({
      variant: 'bars',
      columns: [{ label: '#1', values: [10, 5] }],
    });
    expect(summaryPlots[1]).toEqual({ variant: 'area', points: [10, 20, 30] });
    expect(summaryPlots[3]).toMatchObject({
      variant: 'strip',
      parts: [{ label: 'Segment 1', display: '84%' }],
    });
    expect(summaryPlots[4]).toMatchObject({
      variant: 'donut',
      rings: [{ label: 'Segment 1', display: '$50K', pct: 60 }],
    });
    expect(summaryPlots[5]).toMatchObject({
      variant: 'meters',
      rows: [{ label: 'Item 1', value: 160, max: 200 }],
    });
    expect(summaryPlots[6]).toMatchObject({
      variant: 'sankey',
      flow: {
        src: [['Source 1', 100]],
        mid: [['Stage 1', 100]],
        dst: [['Outcome 1', 100]],
        colors: { 'Source 1': 'var(--wg-s1)' },
      },
    });
    expect(summaryPlots[7]).toMatchObject({
      variant: 'gantt',
      lanes: [{ label: 'Item 1', sublabel: '', amountLabel: '$50K' }],
      axis: ['Start', 'Mid', 'End'],
    });

    const legacyCharts = [
      {
        kind: 'donut' as const,
        ariaLabel: canary,
        slices: [{ label: canary, value: 75, displayValue: '$75' }],
      },
      {
        kind: 'bars' as const,
        ariaLabel: canary,
        groups: [{ label: canary, primary: 10, secondary: 4 }],
      },
      { kind: 'sparkline' as const, ariaLabel: canary, points: [1, 2, 3] },
      {
        kind: 'allocation' as const,
        items: [{ label: canary, current: 2, max: 5, formatted: '2 / 5' }],
      },
    ];
    for (const chart of legacyCharts) {
      expect(JSON.stringify(adaptLegacyChartPlot(chart, true))).not.toContain(canary);
    }
  });
});
