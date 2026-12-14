import type { ChartPlot } from '../grid/stencils';
import type { V8Flow } from '../grid/v8Sankey';
import type {
  StakeholderCardChartSpec,
  StakeholderCardResolvedData,
} from './stakeholderCardProjections';
import type { StakeholderChartPlotPayload } from './stakeholderStencilModels';

function redactSankeyFlow(flow: V8Flow): V8Flow {
  const colorMap: Record<string, string> = {};
  const mapBand = (
    nodes: readonly (readonly [string, number])[],
    prefix: string,
  ): readonly (readonly [string, number])[] =>
    nodes.map(([name, val], idx) => {
      const nextName = `${prefix} ${idx + 1}`;
      const existingColor = flow.colors?.[name];
      if (existingColor) colorMap[nextName] = existingColor;
      return [nextName, val] as const;
    });
  return {
    src: mapBand(flow.src, 'Source'),
    mid: mapBand(flow.mid, 'Stage'),
    dst: mapBand(flow.dst, 'Outcome'),
    a: flow.a,
    b: flow.b,
    ...(flow.colors ? { colors: colorMap } : {}),
  };
}

export function adaptChartPlotFromPayload(
  plot: StakeholderChartPlotPayload,
  summary = false,
): ChartPlot {
  switch (plot.variant) {
    case 'bars':
      return {
        variant: 'bars',
        columns: summary
          ? plot.columns.map((c, idx) => ({ label: `#${idx + 1}`, values: c.values }))
          : plot.columns,
        ...(plot.slots !== undefined ? { slots: plot.slots } : {}),
        ...(plot.series && !summary ? { series: plot.series } : {}),
      };
    case 'area':
      return {
        variant: 'area',
        points: plot.points,
        ...(plot.axis && !summary ? { axis: plot.axis } : {}),
      };
    case 'spark':
      return {
        variant: 'spark',
        points: plot.points,
      };
    case 'strip':
      return {
        variant: 'strip',
        parts: summary
          ? plot.parts.map((part, idx) => ({ ...part, label: `Segment ${idx + 1}` }))
          : plot.parts,
      };
    case 'donut':
      return {
        variant: 'donut',
        rings: summary
          ? plot.rings.map((ring, idx) => ({ ...ring, label: `Segment ${idx + 1}` }))
          : plot.rings,
      };
    case 'meters':
      return {
        variant: 'meters',
        rows: summary
          ? plot.rows.map((row, idx) => ({ ...row, label: `Item ${idx + 1}` }))
          : plot.rows,
      };
    case 'sankey':
      return {
        variant: 'sankey',
        flow: summary ? redactSankeyFlow(plot.flow) : plot.flow,
      };
    case 'gantt':
      return {
        variant: 'gantt',
        lanes: summary
          ? plot.lanes.map((lane, idx) => ({
              ...lane,
              label: `Item ${idx + 1}`,
              sublabel: '',
            }))
          : plot.lanes,
        axis: summary ? ['Start', 'Mid', 'End'] : plot.axis,
        ...(plot.todayPct !== undefined ? { todayPct: plot.todayPct } : {}),
      };
  }
  throw new Error('Unhandled chart plot variant.');
}

export function adaptLegacyChartPlot(chart: StakeholderCardChartSpec, summary = false): ChartPlot {
  switch (chart.kind) {
    case 'donut': {
      const total = Math.max(
        1,
        chart.slices.reduce((sum, s) => sum + Math.max(0, s.value), 0),
      );
      return {
        variant: 'donut',
        rings: chart.slices.slice(0, 3).map((s, idx) => ({
          id: `slice-${idx}`,
          label: summary ? `Segment ${idx + 1}` : s.label,
          display: s.displayValue,
          pct: Math.round((Math.max(0, s.value) / total) * 100),
        })),
      };
    }
    case 'bars':
      return {
        variant: 'bars',
        columns: chart.groups.map((g, idx) => ({
          label: summary ? `#${idx + 1}` : g.label,
          values: g.secondary !== undefined ? [g.primary, g.secondary] : [g.primary],
        })),
      };
    case 'sparkline':
      return {
        variant: 'area',
        points: chart.points,
      };
    case 'allocation':
      return {
        variant: 'meters',
        rows: chart.items.map((item, idx) => ({
          id: `alloc-${idx}`,
          label: summary ? `Item ${idx + 1}` : item.label,
          display: item.formatted,
          value: item.current,
          max: Math.max(1, item.max),
        })),
      };
  }
  throw new Error('Unhandled legacy chart kind.');
}

export function chartTestIdForPlot(data: StakeholderCardResolvedData): string | undefined {
  if (data.stencilPayload?.kind === 'chart') {
    switch (data.stencilPayload.plot.variant) {
      case 'donut':
        return 'stakeholder-donut-chart';
      case 'bars':
        return 'stakeholder-grouped-bar-chart';
      case 'meters':
        return 'stakeholder-allocation-bars';
      case 'area':
      case 'spark':
        return 'stakeholder-sparkline-chart';
      case 'strip':
        return 'stakeholder-strip-chart';
      case 'sankey':
        return 'stakeholder-sankey-chart';
      case 'gantt':
        return 'stakeholder-gantt-chart';
    }
  }
  if (!data.chart) return undefined;
  switch (data.chart.kind) {
    case 'donut':
      return 'stakeholder-donut-chart';
    case 'bars':
      return 'stakeholder-grouped-bar-chart';
    case 'allocation':
      return 'stakeholder-allocation-bars';
    case 'sparkline':
    default:
      return 'stakeholder-sparkline-chart';
  }
}
