import { fireEvent, render, screen, within } from '@testing-library/react';
import { FileCheck, History, Inbox, Users } from 'lucide-react';
import { describe, expect, it, vi } from 'vitest';
import type { CardSize, CardSizeClass } from '../gridTypes';
import { ActionsStencil, FeedStencil, RosterStencil } from './listStencils';
import type { ActionsModel, FeedModel, RosterModel, StencilView } from './stencilTypes';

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

/** Rows under a headline: one on a 1x1 card, two beside it on a wide one, four on two rows. */
const HEADED_ROWS: Record<CardSizeClass, number> = { '1x1': 1, wide: 2, tall: 4, large: 4 };
/** Under a stale line: a row fewer on two rows, and the count alone on one. */
const STALE_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 0, tall: 3, large: 3 };
/** On a phone the header and the button are 44px: a row fewer on two rows, none under a 1x1 count. */
const PHONE_ROWS: Record<CardSizeClass, number> = { '1x1': 0, wide: 1, tall: 3, large: 3 };

const ACTIONS: ActionsModel = {
  total: 7,
  unit: 'waiting on you',
  items: [
    {
      id: 'a1',
      title: 'Approve the spring report',
      detail: 'Due Friday',
      status: { label: 'Due soon', tone: 'warn' },
      icon: FileCheck,
    },
    { id: 'a2', title: 'Sign the award letter' },
    { id: 'a3', title: 'Review two receipts' },
    { id: 'a4', title: 'Answer the funder question' },
    { id: 'a5', title: 'Confirm the site visit' },
  ],
  zeroLine: 'Nothing is waiting on you.',
  action: { label: 'Open all 7' },
};

describe('ActionsStencil', () => {
  it.each(EVERY_SIZE)('draws the count and the rows that fit at %s, each a button', (size) => {
    const { container } = render(
      <ActionsStencil model={ACTIONS} view={view(size)} icon={Inbox} open={vi.fn()} />,
    );
    expect(screen.getByText('7')).toBeInTheDocument();
    const list = screen.getByRole('list', { name: '7 waiting on you' });
    expect(within(list).getAllByRole('button')).toHaveLength(HEADED_ROWS[size]);
    expect(solids(container)).toHaveLength(0);
  });

  it.each(EVERY_SIZE)('gives the stale line the room of a row at %s', (size) => {
    const stale = { ...view(size), stale: true };
    render(<ActionsStencil model={ACTIONS} view={stale} icon={Inbox} open={vi.fn()} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    const list = screen.queryByRole('list', { name: '7 waiting on you' });
    expect(list ? within(list).getAllByRole('button') : []).toHaveLength(STALE_ROWS[size]);
  });

  it.each(EVERY_SIZE)("budgets a phone's 44px header and button at %s", (size) => {
    const phone = { ...view(size), phone: true };
    render(<ActionsStencil model={ACTIONS} view={phone} icon={Inbox} open={vi.fn()} />);
    expect(screen.getByText('7')).toBeInTheDocument();
    const list = screen.queryByRole('list', { name: '7 waiting on you' });
    expect(list ? within(list).getAllByRole('button') : []).toHaveLength(PHONE_ROWS[size]);
  });

  it("opens the pop-up at a row's item", () => {
    const open = vi.fn();
    render(<ActionsStencil model={ACTIONS} view={view('tall')} icon={Inbox} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: /^Approve the spring report/ }));
    expect(open).toHaveBeenCalledWith({ item: 'a1' });
    fireEvent.click(screen.getByRole('button', { name: 'Open all 7' }));
    expect(open).toHaveBeenLastCalledWith(undefined);
  });

  it('says a confirmed zero and draws no rows', () => {
    const zero: ActionsModel = { ...ACTIONS, total: 0, items: [] };
    render(<ActionsStencil model={zero} view={view('large')} icon={Inbox} open={vi.fn()} />);
    expect(screen.getByText('Nothing is waiting on you.')).toBeInTheDocument();
    expect(screen.getByText('0').closest('[data-zero="true"]')).not.toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws the count alone at summary, with no names', () => {
    render(
      <ActionsStencil
        model={ACTIONS}
        view={view('large', 'summary')}
        icon={Inbox}
        open={vi.fn()}
      />,
    );
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Approve the spring report')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws rows still where the card cannot open', () => {
    render(<ActionsStencil model={ACTIONS} view={view('tall')} icon={Inbox} />);
    expect(screen.getByText('Approve the spring report')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});

const FEED: FeedModel = {
  entries: [
    { id: 'f-old', title: 'The rent was paid', at: '2026-12-05T12:00:00Z', when: 'Sat' },
    {
      id: 'f-new',
      title: 'A gift came in',
      detail: 'Online giving',
      at: '2026-12-07T09:40:00Z',
      when: '9:40',
    },
    {
      id: 'f-mid',
      title: 'Two volunteers signed up',
      at: '2026-12-06T17:05:00Z',
      when: 'Yesterday',
    },
  ],
  span: 'this week',
  zeroLine: 'Nothing changed this week.',
  action: { label: 'See everything' },
};

describe('FeedStencil', () => {
  it.each(EVERY_SIZE)('draws rows newest first at %s, each a button', (size) => {
    render(<FeedStencil model={FEED} view={view(size)} icon={History} open={vi.fn()} />);
    const list = screen.getByRole('list', { name: 'Changes this week, newest first' });
    const rows = within(list).getAllByRole('button');
    expect(rows[0]).toHaveAccessibleName(/^A gift came in/);
    expect(rows.length).toBeGreaterThanOrEqual(2);
  });

  it('opens at the entry and tells its time as a date', () => {
    const open = vi.fn();
    render(<FeedStencil model={FEED} view={view('tall')} icon={History} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: /^Two volunteers signed up/ }));
    expect(open).toHaveBeenCalledWith({ item: 'f-mid' });
    expect(screen.getByText('Yesterday')).toHaveAttribute('datetime', '2026-12-06T17:05:00Z');
  });

  it('says a confirmed zero', () => {
    const zero: FeedModel = { ...FEED, entries: [] };
    render(<FeedStencil model={zero} view={view('wide')} icon={History} open={vi.fn()} />);
    expect(screen.getByText('Nothing changed this week.')).toBeInTheDocument();
    expect(screen.getByText('0').closest('[data-zero="true"]')).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('draws the count alone at summary', () => {
    render(
      <FeedStencil model={FEED} view={view('large', 'summary')} icon={History} open={vi.fn()} />,
    );
    expect(screen.getByText('3')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('A gift came in')).toBeNull();
  });
});

const ROSTER: RosterModel = {
  total: 24,
  unit: 'volunteers',
  members: [
    {
      id: 'r1',
      title: 'Maya Chen',
      detail: 'Food pantry',
      status: { label: 'Active', tone: 'ok' },
    },
    {
      id: 'r2',
      title: 'Northside Church',
      status: { label: 'Partner', tone: 'quiet' },
      kind: 'organization',
    },
  ],
  byStatus: [
    { label: 'Active', tone: 'ok', count: 19 },
    { label: 'Paused', tone: 'quiet', count: 5 },
  ],
  zeroLine: 'No volunteers are on the roster yet.',
  action: { label: 'Open the roster' },
};

describe('RosterStencil', () => {
  it.each(EVERY_SIZE)('draws people with their status chips at %s, each a button', (size) => {
    const { container } = render(
      <RosterStencil model={ROSTER} view={view(size)} icon={Users} open={vi.fn()} />,
    );
    expect(screen.getByText('24')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Maya Chen/ })).toBeInTheDocument();
    expect(solids(container)).toHaveLength(0);
  });

  it('opens at the member', () => {
    const open = vi.fn();
    render(<RosterStencil model={ROSTER} view={view('wide')} icon={Users} open={open} />);
    fireEvent.click(screen.getByRole('button', { name: /^Northside Church/ }));
    expect(open).toHaveBeenCalledWith({ item: 'r2' });
  });

  it('draws counts by status at summary, with no names', () => {
    render(
      <RosterStencil model={ROSTER} view={view('tall', 'summary')} icon={Users} open={vi.fn()} />,
    );
    expect(screen.getByText('19 Active')).toBeInTheDocument();
    expect(screen.getByText('5 Paused')).toBeInTheDocument();
    expect(screen.queryByText('Maya Chen')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('keeps the counts by status and drops the line on a 1x1 card at summary', () => {
    render(
      <RosterStencil model={ROSTER} view={view('1x1', 'summary')} icon={Users} open={vi.fn()} />,
    );
    expect(screen.getByText('19 Active')).toBeInTheDocument();
    expect(screen.queryByText('Totals only.')).toBeNull();
  });

  it('says a confirmed zero', () => {
    const zero: RosterModel = { ...ROSTER, total: 0, members: [], byStatus: [] };
    render(<RosterStencil model={zero} view={view('large')} icon={Users} open={vi.fn()} />);
    expect(screen.getByText('No volunteers are on the roster yet.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
