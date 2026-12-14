import { fireEvent, render, screen } from '@testing-library/react';
import { ChartColumn } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSize, CardSizeClass } from '../gridTypes';
import type { GanttLaneDatum } from '../viewEvaluator';
import { ChartStencil, plotHasData } from './chartStencil';
import { CHART_VARIANTS } from './stencilTypes';
import type { ChartModel, ChartPlot, ChartVariant, StencilView } from './stencilTypes';

const SIZES: Record<CardSizeClass, CardSize> = {
  '1x1': { colSpan: 1, rowSpan: 1 },
  wide: { colSpan: 2, rowSpan: 1 },
  tall: { colSpan: 1, rowSpan: 2 },
  large: { colSpan: 2, rowSpan: 2 },
};
const EVERY_SIZE = Object.keys(SIZES) as CardSizeClass[];

function view(size: CardSizeClass, visibility: StencilView['visibility'] = 'full'): StencilView {
  return { size: SIZES[size], sizeClass: size, visibility };
}

const PLOTS: Record<ChartVariant, ChartPlot> = {
  bars: {
    variant: 'bars',
    columns: [
      { label: 'Jul', values: [3, 1] },
      { label: 'Aug', values: [2, 2] },
      { label: 'Sep', values: [4, 0] },
    ],
    series: ['Donations', 'Grants'],
  },
  area: { variant: 'area', points: [52, 50, 47, 44], axis: ['Jan', 'Mar', 'Jun'] },
  spark: { variant: 'spark', points: [61, 63, 68] },
  donut: {
    variant: 'donut',
    rings: [
      { id: 'harbor', label: 'Harbor Fund', display: '72%', pct: 72 },
      { id: 'county', label: 'County grant', display: '45%', pct: 45 },
    ],
  },
  meters: {
    variant: 'meters',
    rows: [
      { id: 'pantry', label: 'Food pantry', display: '$31K of $40K', value: 31, max: 40 },
      { id: 'tutoring', label: 'Tutoring', display: '$22K of $30K', value: 22, max: 30 },
    ],
  },
  strip: {
    variant: 'strip',
    parts: [
      { id: 'programs', label: 'Programs', display: '62%', value: 62 },
      { id: 'admin', label: 'Administration', display: '38%', value: 38 },
    ],
  },
  sankey: {
    variant: 'sankey',
    flow: {
      src: [['Donations', 18]],
      mid: [['Programs', 18]],
      dst: [['Food pantry', 18]],
      a: [[0, 0, 18]],
      b: [[0, 0, 18]],
    },
  },
  gantt: {
    variant: 'gantt',
    lanes: [
      {
        id: 'pantry',
        label: 'Food pantry',
        sublabel: 'Harbor Fund',
        startPct: 0,
        widthPct: 80,
        tone: 's1',
        amountLabel: '$40K',
      },
    ],
    axis: ['Today', 'Mar', 'Jun'],
  },
};

function model(variant: ChartVariant): ChartModel {
  return {
    headline: { display: '$32,400' },
    status: { label: 'Up 8%', tone: 'ok' },
    line: 'Six months.',
    plot: PLOTS[variant],
    plotLabel: `The ${variant} chart, read aloud.`,
    zeroLine: 'Nothing was recorded.',
    action: { label: 'Open income' },
  };
}

/** Sizes too small for a plot's labels, where the headline speaks alone. */
const UNDRAWN = new Set(['gantt 1x1', 'meters 1x1']);
const CASES = CHART_VARIANTS.flatMap((variant) => EVERY_SIZE.map((size) => [variant, size]));

function lane(id: string, label: string): GanttLaneDatum {
  return {
    id,
    label,
    sublabel: 'Harbor Fund',
    startPct: 0,
    widthPct: 60,
    tone: 's1',
    amountLabel: '$40K',
  };
}

describe('ChartStencil', () => {
  const drawn = CASES.filter(([variant, size]) => !UNDRAWN.has(`${variant} ${size}`));
  it.each(drawn)('draws the %s variant at %s, named for a reader', (variant, size) => {
    const v = variant as ChartVariant;
    const { container } = render(
      <ChartStencil model={model(v)} view={view(size as CardSizeClass)} icon={ChartColumn} />,
    );
    expect(screen.getByText('$32,400')).toBeInTheDocument();
    expect(screen.getByLabelText(`The ${v} chart, read aloud.`)).toBeInTheDocument();
    expect(container.querySelectorAll('[data-weight="solid"]')).toHaveLength(0);
  });

  const undrawn = CASES.filter(([variant, size]) => UNDRAWN.has(`${variant} ${size}`));
  it.each(undrawn)('leaves the %s plot off a %s card, where it does not fit', (variant, size) => {
    const v = variant as ChartVariant;
    render(<ChartStencil model={model(v)} view={view(size as CardSizeClass)} icon={ChartColumn} />);
    expect(screen.getByText('$32,400')).toBeInTheDocument();
    expect(screen.queryByLabelText(`The ${v} chart, read aloud.`)).toBeNull();
  });

  it('draws the Gantt lanes that fit: one beside the headline, three on two rows', () => {
    const lanes: ChartModel = {
      ...model('gantt'),
      plot: {
        variant: 'gantt',
        lanes: [lane('pantry', 'Food pantry'), lane('tutor', 'Tutoring'), lane('coat', 'Coats')],
        axis: ['Today', 'Mar', 'Jun'],
      },
    };
    const { rerender } = render(
      <ChartStencil model={lanes} view={view('wide')} icon={ChartColumn} />,
    );
    expect(screen.getByText('Food pantry')).toBeInTheDocument();
    expect(screen.queryByText('Tutoring')).toBeNull();
    rerender(<ChartStencil model={lanes} view={view('large')} icon={ChartColumn} />);
    expect(screen.getByText('Coats')).toBeInTheDocument();
  });

  it('keeps the donut legend to the rows that fit beside the headline', () => {
    const rings: ChartModel = {
      ...model('donut'),
      plot: {
        variant: 'donut',
        rings: [
          { id: 'harbor', label: 'Harbor Fund', display: '72%', pct: 72 },
          { id: 'county', label: 'County grant', display: '45%', pct: 45 },
          { id: 'open', label: 'Unrestricted', display: '30%', pct: 30 },
        ],
      },
    };
    const { rerender } = render(
      <ChartStencil model={rings} view={view('wide')} icon={ChartColumn} open={vi.fn()} />,
    );
    expect(screen.getByRole('button', { name: /County grant/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Unrestricted/ })).toBeNull();
    rerender(<ChartStencil model={rings} view={view('large')} icon={ChartColumn} open={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Unrestricted/ })).toBeInTheDocument();
  });

  it('says a confirmed zero in place of a chart of zeros', () => {
    const zero: ChartModel = {
      ...model('bars'),
      headline: { display: '$0', zero: true },
      plot: { variant: 'bars', columns: [{ label: 'Jul', values: [0] }] },
    };
    render(<ChartStencil model={zero} view={view('large')} icon={ChartColumn} open={vi.fn()} />);
    expect(screen.getByText('Nothing was recorded.')).toBeInTheDocument();
    expect(screen.getByText('$0').closest('[data-zero="true"]')).not.toBeNull();
    expect(screen.queryByLabelText('The bars chart, read aloud.')).toBeNull();
  });

  it('opens the pop-up at a slice from its legend row', () => {
    const open = vi.fn();
    render(
      <ChartStencil model={model('donut')} view={view('tall')} icon={ChartColumn} open={open} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /County grant/ }));
    expect(open).toHaveBeenCalledWith({ category: 'county' });
  });

  it('draws the series as a legend, not as buttons', () => {
    render(
      <ChartStencil model={model('bars')} view={view('large')} icon={ChartColumn} open={vi.fn()} />,
    );
    expect(screen.getByRole('list', { name: 'Series' })).toHaveTextContent('Donations');
    expect(screen.queryByRole('button', { name: /Donations/ })).toBeNull();
  });

  it('draws slices still at summary and keeps the one button', () => {
    const open = vi.fn();
    render(
      <ChartStencil
        model={model('meters')}
        view={view('tall', 'summary')}
        icon={ChartColumn}
        open={open}
      />,
    );
    expect(screen.queryByRole('button', { name: /Food pantry/ })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Open income' }));
    expect(open).toHaveBeenCalledWith(undefined);
  });

  it('knows when a plot has nothing to draw', () => {
    expect(plotHasData({ variant: 'spark', points: [0, 0] })).toBe(false);
    expect(plotHasData({ variant: 'meters', rows: [] })).toBe(false);
    expect(plotHasData(PLOTS.gantt)).toBe(true);
  });
});
