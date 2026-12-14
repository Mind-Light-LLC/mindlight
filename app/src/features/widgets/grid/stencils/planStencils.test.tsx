import { fireEvent, render, screen, within } from '@testing-library/react';
import { CalendarDays, ListChecks, Workflow } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSize, CardSizeClass } from '../gridTypes';
import { CalendarStencil, ChecklistStencil, PipelineStencil } from './planStencils';
import type { CalendarModel, ChecklistModel, PipelineModel, StencilView } from './stencilTypes';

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

const solids = (root: HTMLElement) => root.querySelectorAll('[data-weight="solid"]');

const PIPELINE: PipelineModel = {
  stages: [
    { id: 'identify', label: 'Identify', count: 8, amount: '$64K' },
    { id: 'cultivate', label: 'Cultivate', count: 5 },
    { id: 'ask', label: 'Ask', count: 3 },
    { id: 'pledged', label: 'Pledged', count: 2 },
  ],
  line: '$153K in 18 asks',
  zeroLine: 'No asks are in progress.',
  action: { label: 'Open the pipeline' },
};
/** Stage tiles each size holds: two on a 1x1 card, four on the rest. */
const STAGE_TILES: Record<CardSizeClass, number> = { '1x1': 2, wide: 4, tall: 4, large: 4 };

describe('PipelineStencil', () => {
  it.each(EVERY_SIZE)('draws the stages that fit at %s, each opening that stage', (size) => {
    const open = vi.fn();
    const { container } = render(
      <PipelineStencil model={PIPELINE} view={view(size)} icon={Workflow} open={open} />,
    );
    const stages = within(screen.getByRole('list', { name: '$153K in 18 asks' })).getAllByRole(
      'button',
    );
    expect(stages).toHaveLength(STAGE_TILES[size]);
    expect(stages[0]).toHaveAccessibleName(/Identify/);
    fireEvent.click(stages[0]);
    expect(open).toHaveBeenCalledWith({ category: 'identify' });
    expect(solids(container)).toHaveLength(0);
  });

  it('says a confirmed zero', () => {
    const zero: PipelineModel = {
      ...PIPELINE,
      stages: PIPELINE.stages.map((stage) => ({ ...stage, count: 0 })),
    };
    render(<PipelineStencil model={zero} view={view('tall')} icon={Workflow} open={vi.fn()} />);
    expect(screen.getByText('No asks are in progress.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Identify/ })).toBeNull();
  });

  it('keeps the counts and draws the stages still at summary', () => {
    render(
      <PipelineStencil
        model={PIPELINE}
        view={view('large', 'summary')}
        icon={Workflow}
        open={vi.fn()}
      />,
    );
    expect(screen.getByText('8')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Identify/ })).toBeNull();
  });
});

const WEEK: CalendarModel['week'] = [
  { date: '2026-12-07', weekday: 'Mon', day: 7, count: 2, today: true },
  { date: '2026-12-08', weekday: 'Tue', day: 8, count: 0 },
  { date: '2026-12-09', weekday: 'Wed', day: 9, count: 1 },
  { date: '2026-12-10', weekday: 'Thu', day: 10, count: 0 },
  { date: '2026-12-11', weekday: 'Fri', day: 11, count: 0 },
  { date: '2026-12-12', weekday: 'Sat', day: 12, count: 0 },
  { date: '2026-12-13', weekday: 'Sun', day: 13, count: 0 },
];

const CALENDAR: CalendarModel = {
  week: WEEK,
  entries: [
    { id: 'c1', title: 'Board meeting', date: '2026-12-07', when: 'Today' },
    {
      id: 'c2',
      title: 'Grant report due',
      detail: 'Harbor Fund',
      date: '2026-12-09',
      when: 'Wed 9',
    },
  ],
  zeroLine: 'Nothing is on the calendar this week.',
  action: { label: 'Open the calendar' },
};

describe('CalendarStencil', () => {
  it.each(EVERY_SIZE)('draws the week at %s, and a day with items opens at that day', (size) => {
    const open = vi.fn();
    render(<CalendarStencil model={CALENDAR} view={view(size)} icon={CalendarDays} open={open} />);
    const days = within(screen.getByRole('group', { name: 'This week' })).getAllByRole('button');
    expect(days).toHaveLength(2);
    expect(days[0]).toHaveAttribute('data-today', 'true');
    fireEvent.click(days[1]);
    expect(open).toHaveBeenCalledWith({ period: '2026-12-09' });
    expect(
      within(screen.getByRole('list', { name: 'Coming up' })).getAllByRole('button').length,
    ).toBeGreaterThanOrEqual(1);
  });

  it('opens a dated row at its item and its day', () => {
    const open = vi.fn();
    render(
      <CalendarStencil model={CALENDAR} view={view('tall')} icon={CalendarDays} open={open} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Grant report due/ }));
    expect(open).toHaveBeenCalledWith({ item: 'c2', period: '2026-12-09' });
  });

  it("draws a phone's days still, narrower than a 44px target, and its rows open", () => {
    const open = vi.fn();
    const phone = { ...view('tall'), phone: true };
    render(<CalendarStencil model={CALENDAR} view={phone} icon={CalendarDays} open={open} />);
    const week = screen.getByRole('group', { name: 'This week' });
    expect(within(week).queryAllByRole('button')).toHaveLength(0);
    expect(within(week).getByText('Mon')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^Board meeting/ }));
    expect(open).toHaveBeenCalledWith({ item: 'c1', period: '2026-12-07' });
  });

  it("keeps a phone's 1x1 card to the week, with no row it cannot fit", () => {
    const phone = { ...view('1x1'), phone: true };
    render(<CalendarStencil model={CALENDAR} view={phone} icon={CalendarDays} open={vi.fn()} />);
    expect(screen.getByRole('group', { name: 'This week' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Coming up' })).toBeNull();
  });

  it('says an empty week in words', () => {
    const zero: CalendarModel = {
      ...CALENDAR,
      week: WEEK.map((day) => ({ ...day, count: 0 })),
      entries: [],
    };
    render(<CalendarStencil model={zero} view={view('tall')} icon={CalendarDays} open={vi.fn()} />);
    expect(screen.getByText('Nothing is on the calendar this week.')).toBeInTheDocument();
    const week = screen.getByRole('group', { name: 'This week' });
    expect(within(week).queryAllByRole('button')).toHaveLength(0);
  });

  it('draws the week count alone at summary', () => {
    render(
      <CalendarStencil
        model={CALENDAR}
        view={view('large', 'summary')}
        icon={CalendarDays}
        open={vi.fn()}
      />,
    );
    expect(screen.getByText('3 this week. Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Board meeting')).toBeNull();
    const week = screen.getByRole('group', { name: 'This week' });
    expect(within(week).queryAllByRole('button')).toHaveLength(0);
  });
});

const CHECKLIST: ChecklistModel = {
  done: 1,
  total: 4,
  items: [
    { id: 'k1', title: 'Name a lead', state: 'done' },
    { id: 'k2', title: 'Add the budget', state: 'todo' },
    {
      id: 'k3',
      title: 'Upload the board list',
      detail: 'Waiting on the secretary',
      state: 'blocked',
    },
    { id: 'k4', title: 'Sign the policy', state: 'due', due: 'Fri 11' },
  ],
  zeroLine: 'There is nothing to check off yet.',
  action: { label: 'Open the steps' },
};

describe('ChecklistStencil', () => {
  it.each(EVERY_SIZE)('draws progress and the items, blocked first, at %s', (size) => {
    const { container } = render(
      <ChecklistStencil model={CHECKLIST} view={view(size)} icon={ListChecks} open={vi.fn()} />,
    );
    expect(screen.getByRole('progressbar', { name: '1 of 4 done' })).toBeInTheDocument();
    const rows = within(screen.getByRole('list', { name: '1 of 4 done' })).getAllByRole('button');
    expect(rows[0]).toHaveAccessibleName(/^Blocked: Upload the board list/);
    expect(solids(container)).toHaveLength(0);
  });

  it('opens at the item and says its state to a reader', () => {
    const open = vi.fn();
    render(
      <ChecklistStencil model={CHECKLIST} view={view('tall')} icon={ListChecks} open={open} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Due: Sign the policy/ }));
    expect(open).toHaveBeenCalledWith({ item: 'k4' });
  });

  it('says a confirmed zero', () => {
    const zero: ChecklistModel = { ...CHECKLIST, done: 0, total: 0, items: [] };
    render(<ChecklistStencil model={zero} view={view('large')} icon={ListChecks} open={vi.fn()} />);
    expect(screen.getByText('There is nothing to check off yet.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).toBeNull();
  });

  it('draws progress alone at summary', () => {
    render(
      <ChecklistStencil
        model={CHECKLIST}
        view={view('large', 'summary')}
        icon={ListChecks}
        open={vi.fn()}
      />,
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Sign the policy')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
