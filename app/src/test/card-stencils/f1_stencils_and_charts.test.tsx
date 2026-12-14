import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import {
  CHART_VARIANTS,
  CardFace,
  STENCIL_KINDS,
  type ChartPlot,
  type ChartVariant,
  type StencilKind,
  type StencilModels,
} from '@features/widgets';
import {
  SAMPLE_MODELS,
  SAMPLE_WEEK,
  assertStencilInvariants,
  makeStencilModule,
  slotAt,
} from './stencilTestHarness';

const p = (l: string, v: number): [string, number] => [l, v];
const CHART_PLOTS: Record<ChartVariant, ChartPlot> = {
  bars: {
    variant: 'bars',
    columns: [
      { label: 'Oct', values: [12, 8] },
      { label: 'Nov', values: [15, 10] },
    ],
    series: ['Grants', 'Donors'],
  },
  area: { variant: 'area', points: [10, 14, 18, 22], axis: ['Oct', 'Nov', 'Dec', 'Jan'] },
  spark: { variant: 'spark', points: [4, 7, 5, 9] },
  donut: {
    variant: 'donut',
    rings: [{ id: 'r1', label: 'Unrestricted', display: '64%', pct: 64 }],
  },
  meters: {
    variant: 'meters',
    rows: [{ id: 'm1', label: 'Pantry', display: '$18K', value: 18, max: 25 }],
  },
  strip: {
    variant: 'strip',
    parts: [
      { id: 's1', label: 'Programs', display: '70%', value: 70 },
      { id: 's2', label: 'Ops', display: '30%', value: 30 },
    ],
  },
  sankey: {
    variant: 'sankey',
    flow: {
      src: [p('Grants', 60), p('Donors', 40)],
      mid: [p('Programs', 78), p('Ops', 22)],
      dst: [p('Pantry', 50), p('Rent', 50)],
      a: [
        [0, 0, 60],
        [1, 0, 18],
        [1, 1, 22],
      ],
      b: [
        [0, 0, 50],
        [0, 1, 28],
        [1, 1, 22],
      ],
    },
  },
  gantt: {
    variant: 'gantt',
    lanes: [['cohort', 'Spring Cohort', 'Harbor Fund', 70, 's1', '$40K', false]],
    axis: ['Jan', 'Jun', 'Dec'],
    todayPct: 45,
  },
};

describe('F1: 10 Stencils & 8 Chart Variants (Tier 1 & Tier 2)', () => {
  it('T1-1: renders all 10 STENCIL_KINDS via CardFace and satisfies invariants', () => {
    for (const kind of STENCIL_KINDS) {
      const mod = makeStencilModule(kind, SAMPLE_MODELS[kind]);
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />,
      );
      expect(container.querySelector(`[data-stencil="${kind}"]`)).toBeInTheDocument();
      expect(assertStencilInvariants(container)).toBe(1);
      unmount();
    }
  });

  it('T1-2: renders all 8 CHART_VARIANTS with data-variant attributes at 2x2', () => {
    for (const variant of CHART_VARIANTS) {
      const mod = makeStencilModule('chart', {
        headline: { display: '$52K' },
        line: `Variant ${variant}`,
        plot: CHART_PLOTS[variant],
        plotLabel: `${variant} chart`,
        zeroLine: 'No data to plot.',
      });
      const { container, unmount } = render(
        <CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />,
      );
      expect(container.querySelector(`[data-variant="${variant}"]`)).toBeInTheDocument();
      expect(assertStencilInvariants(container)).toBe(1);
      unmount();
    }
  });

  it('T1-3: ChecklistStencil sorts items blocked -> due -> todo -> done', () => {
    const mod = makeStencilModule('checklist', {
      done: 1,
      total: 4,
      items: [
        { id: 'c-done', title: 'Item Done', state: 'done' },
        { id: 'c-todo', title: 'Item Todo', state: 'todo' },
        { id: 'c-due', title: 'Item Due', state: 'due' },
        { id: 'c-blocked', title: 'Item Blocked', state: 'blocked' },
      ],
      zeroLine: 'No tasks.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 3)} open={vi.fn()} />);
    const titles = [...container.querySelectorAll('li button')].map((el) =>
      (el.textContent ?? '').replace(/^(Blocked|Due|To do|Done):\s*/, ''),
    );
    expect(titles).toEqual(['Item Blocked', 'Item Due', 'Item Todo', 'Item Done']);
  });

  it('T1-4: FeedStencil sorts entries newest-first by ISO timestamp', () => {
    const mod = makeStencilModule('feed', {
      entries: [
        { id: 'old', title: 'Older entry', at: '2026-12-01T08:00:00Z', when: 'Dec 1' },
        { id: 'new', title: 'Newest entry', at: '2026-12-07T10:00:00Z', when: '10:00' },
        { id: 'mid', title: 'Middle entry', at: '2026-12-04T09:00:00Z', when: 'Dec 4' },
      ],
      span: 'this week',
      zeroLine: 'Nothing changed.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />);
    const buttons = [...container.querySelectorAll('li button')];
    expect(buttons.map((b) => b.textContent)).toEqual([
      expect.stringContaining('Newest entry'),
      expect.stringContaining('Middle entry'),
      expect.stringContaining('Older entry'),
    ]);
  });

  it('T1-5: GoalStencil exposes role=img percentage label, target, and status chip', () => {
    render(
      <CardFace
        module={makeStencilModule('goal', SAMPLE_MODELS.goal)}
        slot={slotAt(2, 2)}
        open={vi.fn()}
      />,
    );
    expect(screen.getByRole('img', { name: '70% of the target' })).toBeInTheDocument();
    expect(screen.getByText('$84,500')).toBeInTheDocument();
    expect(screen.getByText('of $120,000')).toBeInTheDocument();
    expect(screen.getByText('On pace')).toBeInTheDocument();
  });

  it('T1-6: SetupStencil renders solid start button and step completion labels', () => {
    const mod = makeStencilModule('setup', {
      title: 'Connect QuickBooks',
      message: 'Sync actuals cleanly.',
      start: { label: 'Connect books', run: vi.fn() },
      steps: [
        { label: 'Pick provider', done: true },
        { label: 'Grant read access', done: false },
      ],
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} open={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Connect books' })).toHaveAttribute(
      'data-weight',
      'solid',
    );
    expect(container.querySelectorAll('[data-weight="solid"]')).toHaveLength(1);
    expect(screen.getByText('Done:')).toBeInTheDocument();
    expect(screen.getByText('To do:')).toBeInTheDocument();
  });

  it('T2-1: renders confirmed-zero zeroLine on actions, feed, roster, pipeline, and calendar', () => {
    const zeroCases: Array<[StencilKind, StencilModels[StencilKind]]> = [
      ['actions', { total: 0, unit: 'waiting', items: [], zeroLine: 'Nothing is waiting on you.' }],
      ['feed', { entries: [], span: 'this week', zeroLine: 'No activity this week.' }],
      ['roster', { total: 0, unit: 'members', members: [], byStatus: [], zeroLine: 'No members.' }],
      [
        'pipeline',
        {
          stages: [{ id: 's', label: 'Draft', count: 0 }],
          line: 'Empty',
          zeroLine: 'No active grants.',
        },
      ],
      ['calendar', { week: [...SAMPLE_WEEK], entries: [], zeroLine: 'Clear calendar this week.' }],
    ];
    for (const [kind, model] of zeroCases) {
      const { container, unmount } = render(
        <CardFace module={makeStencilModule(kind, model)} slot={slotAt(2, 2)} open={vi.fn()} />,
      );
      expect(container.querySelector('[data-zero="true"]')).toBeInTheDocument();
      expect(screen.getByText((model as { zeroLine: string }).zeroLine)).toBeInTheDocument();
      unmount();
    }
  });

  it('T2-2: GoalStencil clamps negative pct to 0% and keeps >100% percentage text', () => {
    const neg = makeStencilModule('goal', {
      value: { display: '$0', zero: true },
      target: 'of $10,000',
      pct: -15,
    });
    const { unmount } = render(<CardFace module={neg} slot={slotAt(2, 2)} />);
    expect(screen.getByRole('img', { name: '0% of the target' })).toBeInTheDocument();
    unmount();

    const over = makeStencilModule('goal', {
      value: { display: '$14,000' },
      target: 'of $10,000',
      pct: 140,
    });
    render(<CardFace module={over} slot={slotAt(2, 2)} />);
    expect(screen.getByRole('img', { name: '140% of the target' })).toBeInTheDocument();
  });

  it('T2-3: ChartStencil renders zeroLine fallback for empty or zero plots across variants', () => {
    const emptyPlots: ChartPlot[] = [
      { variant: 'bars', columns: [{ label: 'Jan', values: [0, 0] }] },
      { variant: 'area', points: [0, 0, 0] },
      { variant: 'spark', points: [0, 0] },
      { variant: 'donut', rings: [] },
      { variant: 'meters', rows: [] },
      { variant: 'strip', parts: [{ id: 'p', label: 'None', display: '0%', value: 0 }] },
      {
        variant: 'sankey',
        flow: { src: [['N', 0]], mid: [['P', 0]], dst: [['O', 0]], a: [[0, 0, 0]], b: [[0, 0, 0]] },
      },
      { variant: 'gantt', lanes: [], axis: ['Q1', 'Q2', 'Q3'] },
    ];
    for (const plot of emptyPlots) {
      const mod = makeStencilModule('chart', {
        headline: { display: '$0', zero: true },
        plot,
        plotLabel: 'Empty',
        zeroLine: 'Nothing plotted yet.',
      });
      const { container, unmount } = render(<CardFace module={mod} slot={slotAt(2, 2)} />);
      expect(screen.getByText('Nothing plotted yet.')).toBeInTheDocument();
      expect(container.querySelector('[data-variant]')).toBeNull();
      unmount();
    }
  });

  it('T2-4: ChecklistStencil with total=0 draws zeroLine and suppresses list', () => {
    const mod = makeStencilModule('checklist', {
      done: 0,
      total: 0,
      items: [],
      zeroLine: 'All launch checklists cleared.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} />);
    expect(screen.getByText('All launch checklists cleared.')).toBeInTheDocument();
    expect(container.querySelector('ul')).toBeNull();
  });

  it('T2-5: FeedStencil with empty entries shows zero count and zeroLine', () => {
    const mod = makeStencilModule('feed', {
      entries: [],
      span: 'this month',
      zeroLine: 'Quiet month so far.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} />);
    expect(screen.getByText('Quiet month so far.')).toBeInTheDocument();
    expect(container.querySelector('[data-zero="true"]')).toBeInTheDocument();
  });

  it('T2-6: PipelineStencil with zero total omits stage tiles and speaks zeroLine', () => {
    const mod = makeStencilModule('pipeline', {
      stages: [{ id: 'd', label: 'Draft', count: 0 }],
      line: 'Zero',
      zeroLine: 'No active grant stages.',
    });
    const { container } = render(<CardFace module={mod} slot={slotAt(2, 2)} />);
    expect(screen.getByText('No active grant stages.')).toBeInTheDocument();
    expect(container.querySelector('ul')).toBeNull();
  });
});
