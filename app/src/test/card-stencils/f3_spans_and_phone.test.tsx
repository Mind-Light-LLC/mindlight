import { render, screen, within } from '@testing-library/react';
import { Inbox } from 'lucide-react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardFace, CardFrame, sizeClass, type CardSizeClass } from '@features/widgets';
import { makeStencilModule, makeTestCard, slotAt, stubPhoneViewport } from './stencilTestHarness';

let cleanupViewport: (() => void) | null = null;

afterEach(() => {
  cleanupViewport?.();
  cleanupViewport = null;
});

const ACTIONS_MOD = makeStencilModule('actions', {
  total: 3,
  unit: 'waiting on you',
  items: [
    { id: 'i1', title: 'Approve grant budget' },
    { id: 'i2', title: 'Review volunteer roster' },
  ],
  zeroLine: 'Nothing waiting.',
  action: { label: 'Open all 3' },
});

const WEEK = [
  { date: '2026-12-07', weekday: 'Mon', day: 7, count: 2, today: true },
  { date: '2026-12-08', weekday: 'Tue', day: 8, count: 1 },
  { date: '2026-12-09', weekday: 'Wed', day: 9, count: 0 },
  { date: '2026-12-10', weekday: 'Thu', day: 10, count: 0 },
  { date: '2026-12-11', weekday: 'Fri', day: 11, count: 0 },
  { date: '2026-12-12', weekday: 'Sat', day: 12, count: 0 },
  { date: '2026-12-13', weekday: 'Sun', day: 13, count: 0 },
];

describe('F3: Grid Spans & Phone Responsive Layout (Tier 1 & Tier 2)', () => {
  it('T1-1: maps all 6 span combinations to canonical sizeClass and CardFrame data-size', () => {
    const spans: Array<[number, number, CardSizeClass]> = [
      [1, 1, '1x1'],
      [2, 1, 'wide'],
      [2, 2, 'large'],
      [4, 1, 'wide'],
      [1, 2, 'tall'],
      [4, 2, 'large'],
    ];
    const card = makeTestCard({ key: 'spans', title: 'Span card', page: 'programs' });
    for (const [cols, rows, expected] of spans) {
      expect(sizeClass({ colSpan: cols, rowSpan: rows })).toBe(expected);
      const slot = slotAt(cols, rows, { card });
      const { container, unmount } = render(
        <CardFrame slot={slot} icon={Inbox} state={{ status: 'ready' }}>
          <CardFace module={ACTIONS_MOD} slot={slot} open={vi.fn()} />
        </CardFrame>,
      );
      expect(container.querySelector('article')).toHaveAttribute('data-size', expected);
      expect(container.querySelector('[data-stencil]')).toHaveAttribute('data-size', expected);
      unmount();
    }
  });

  it('T1-2: wide cards with head and body set data-layout=side while 1x1/tall/large use stack', () => {
    const cases: Array<[number, number, string]> = [
      [2, 1, 'side'],
      [4, 1, 'side'],
      [1, 1, 'stack'],
      [1, 2, 'stack'],
      [2, 2, 'stack'],
    ];
    for (const [cols, rows, layout] of cases) {
      const { container, unmount } = render(
        <CardFace module={ACTIONS_MOD} slot={slotAt(cols, rows)} open={vi.fn()} />,
      );
      expect(container.querySelector('[data-stencil]')).toHaveAttribute('data-layout', layout);
      unmount();
    }
  });

  it('T1-3: renders foot StencilButton only when rowSpan > 1', () => {
    for (const [cols, rows, expectFoot] of [
      [1, 1, false],
      [2, 1, false],
      [4, 1, false],
      [1, 2, true],
      [2, 2, true],
      [4, 2, true],
    ] as const) {
      const { unmount } = render(
        <CardFace module={ACTIONS_MOD} slot={slotAt(cols, rows)} open={vi.fn()} />,
      );
      if (expectFoot) {
        expect(screen.getByRole('button', { name: 'Open all 3' })).toBeInTheDocument();
      } else {
        expect(screen.queryByRole('button', { name: 'Open all 3' })).toBeNull();
      }
      unmount();
    }
  });

  it('T1-4: GoalStencil omits line at 1x1 and shows it at 2x1 and 2x2', () => {
    const goal = makeStencilModule('goal', {
      value: { display: '$84,500' },
      target: 'of $120,000',
      pct: 70,
      line: 'Ends March 31.',
    });
    const { rerender } = render(<CardFace module={goal} slot={slotAt(1, 1)} />);
    expect(screen.getByText('of $120,000')).toBeInTheDocument();
    expect(screen.queryByText('Ends March 31.')).toBeNull();

    rerender(<CardFace module={goal} slot={slotAt(2, 1)} />);
    expect(screen.getByText('Ends March 31.')).toBeInTheDocument();
  });

  it('T1-5: SetupStencil hides message and steps at 1x1 while keeping title and solid start', () => {
    const setup = makeStencilModule('setup', {
      title: 'Programs',
      message: 'Pick a template for your first cohort.',
      start: { label: 'Start a program', run: vi.fn() },
      steps: [{ label: 'Name the program', done: false }],
    });
    const { rerender } = render(<CardFace module={setup} slot={slotAt(1, 1)} open={vi.fn()} />);
    expect(screen.getByText('Programs')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start a program' })).toBeInTheDocument();
    expect(screen.queryByText('Pick a template for your first cohort.')).toBeNull();
    expect(screen.queryByText('Name the program')).toBeNull();

    rerender(<CardFace module={setup} slot={slotAt(2, 2)} open={vi.fn()} />);
    expect(screen.getByText('Pick a template for your first cohort.')).toBeInTheDocument();
    expect(screen.getByText('Name the program')).toBeInTheDocument();
  });

  it('T2-1: tight mode (stale && rowSpan === 1) sets data-tight=true and drops list body', () => {
    const { container, rerender } = render(
      <CardFace module={ACTIONS_MOD} slot={slotAt(2, 1)} stale open={vi.fn()} />,
    );
    const face = container.querySelector('[data-stencil="actions"]');
    expect(face).toHaveAttribute('data-tight', 'true');
    expect(screen.queryByText('Approve grant budget')).toBeNull();

    rerender(<CardFace module={ACTIONS_MOD} slot={slotAt(2, 2)} stale open={vi.fn()} />);
    expect(container.querySelector('[data-stencil="actions"]')).not.toHaveAttribute('data-tight');
    expect(screen.getByText('Approve grant budget')).toBeInTheDocument();
  });

  it('T2-2: chart plotFits suppresses sankey unless >1x1 and suppresses gantt/meters at 1x1', () => {
    const sankey = makeStencilModule('chart', {
      headline: { display: '$100K' },
      plot: {
        variant: 'sankey',
        flow: {
          src: [['Grants', 100]],
          mid: [['Pool', 100]],
          dst: [['Programs', 100]],
          a: [[0, 0, 100]],
          b: [[0, 0, 100]],
        },
      },
      plotLabel: 'Money flow',
      zeroLine: 'No flow.',
    });
    for (const [cols, rows, shown] of [
      [1, 1, false],
      [2, 1, false],
      [1, 2, false],
      [2, 2, true],
    ] as const) {
      const { container, unmount } = render(<CardFace module={sankey} slot={slotAt(cols, rows)} />);
      expect(Boolean(container.querySelector('[data-variant="sankey"]'))).toBe(shown);
      unmount();
    }

    const meters = makeStencilModule('chart', {
      headline: { display: '$40K' },
      plot: {
        variant: 'meters',
        rows: [{ id: 'm1', label: 'Pantry', display: '$40K', value: 40, max: 50 }],
      },
      plotLabel: 'Funds',
      zeroLine: 'No funds.',
    });
    const { container: c1, unmount: u1 } = render(<CardFace module={meters} slot={slotAt(1, 1)} />);
    expect(c1.querySelector('[data-variant="meters"]')).toBeNull();
    u1();
    const { container: c2 } = render(<CardFace module={meters} slot={slotAt(2, 1)} />);
    expect(c2.querySelector('[data-variant="meters"]')).toBeInTheDocument();
  });

  it('T2-3: compact 1x1 donut/bars/area omits legend, axis, and slice buttons', () => {
    const donut = makeStencilModule('chart', {
      headline: { display: '64%' },
      line: 'Unrestricted',
      plot: {
        variant: 'donut',
        rings: [{ id: 'r1', label: 'Unrestricted', display: '64%', pct: 64 }],
      },
      plotLabel: 'Fund mix',
      zeroLine: 'No funds.',
    });
    const { container, rerender } = render(
      <CardFace module={donut} slot={slotAt(1, 1)} open={vi.fn()} />,
    );
    expect(container.querySelector('[data-variant="donut"]')).toHaveAttribute(
      'data-compact',
      'true',
    );
    expect(screen.queryByRole('button', { name: /Unrestricted/ })).toBeNull();

    rerender(<CardFace module={donut} slot={slotAt(2, 1)} open={vi.fn()} />);
    expect(container.querySelector('[data-variant="donut"]')).not.toHaveAttribute('data-compact');
    expect(screen.getByRole('button', { name: /Unrestricted/ })).toBeInTheDocument();
  });

  it('T2-4: phone (<640px matchMedia) hides rows on 1x1 list stencils and reacts to orientation change', () => {
    const vp = stubPhoneViewport(true);
    cleanupViewport = vp.restore;
    render(<CardFace module={ACTIONS_MOD} slot={slotAt(1, 1)} open={vi.fn()} />);
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Approve grant budget' })).toBeNull();

    vp.setPhone(false);
    expect(screen.getByRole('button', { name: 'Approve grant budget' })).toBeInTheDocument();
  });

  it('T2-5: phone CalendarStencil renders week days as static spans instead of buttons', () => {
    const calendar = makeStencilModule('calendar', {
      week: WEEK,
      entries: [{ id: 'e1', title: 'Site visit', date: '2026-12-07', when: 'Today' }],
      zeroLine: 'Nothing due.',
    });
    const vp = stubPhoneViewport(true);
    cleanupViewport = vp.restore;

    render(<CardFace module={calendar} slot={slotAt(2, 2)} open={vi.fn()} />);
    const weekGroup = screen.getByRole('group', { name: 'This week' });
    expect(within(weekGroup).queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByRole('button', { name: /Site visit/ })).toBeInTheDocument();

    vp.setPhone(false);
    expect(within(weekGroup).getAllByRole('button')).toHaveLength(2);
  });
});
