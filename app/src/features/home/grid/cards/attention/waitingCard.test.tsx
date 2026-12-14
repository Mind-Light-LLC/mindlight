import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NonprofitMemberTaskRow } from '@api';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { CardFace, ExpandedStencilSurface, cardSize } from '@features/widgets';
import type { CardSlot, CardSizeClass, ExpandedStencilContext } from '@features/widgets';
import type { HomePageData } from '../../data/HomePageDataProvider';
import { HomePageDataValue } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { HomeShellProvider } from '../../homeShell';

const ledger = vi.hoisted(() => vi.fn());
vi.mock('@features/agent-tasks', () => ({
  useAgentTaskLedger: ledger,
  workspaceLabelForTab: (tab: string) =>
    tab === 'grants' ? 'Grants' : tab === 'donors' ? 'Donors' : 'Phil',
  TasksSurface: () => null,
}));

import { resolveWaitingTabTarget, waitingCard, waitingModule } from './waitingCard';

const NOW = new Date('2026-11-10T12:00:00Z');
const draft = (id: string, tab: string, createdAt: string, canDecide = true) =>
  ({ id, title: `Draft ${id}`, workspaceTabId: tab, createdAt, canDecide }) as AgentTaskRecord;
const task = (id: string, status: string, due_date: string | null = null) =>
  ({
    id,
    status,
    created_at: '2026-11-08T09:00:00Z',
    title: `Task ${id}`,
    due_date,
  }) as NonprofitMemberTaskRow;

const slotAt = (
  sizeClass: CardSizeClass,
  visibility: CardSlot['visibility'] = 'full',
  cols = sizeClass === 'wide' ? 2 : sizeClass === '1x1' ? 1 : 2,
  rows = sizeClass === '1x1' || sizeClass === 'wide' ? 1 : 2,
): CardSlot => ({
  card: waitingCard,
  visibility,
  savedSize: cardSize(cols, rows),
  size: cardSize(cols, rows),
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

const setActiveTab = vi.fn();
function wrap(data: HomePageData) {
  return ({ children }: { children: ReactNode }) => (
    <HomeShellProvider value={{ setActiveTab, userId: 'u-1' }}>
      <HomePageDataValue value={data}>{children}</HomePageDataValue>
    </HomeShellProvider>
  );
}

const full = () =>
  homePageFixture(
    {
      ledger: {
        approvals: [
          draft('d1', 'grants', '2026-11-03T10:00:00Z'),
          draft('d2', 'donors', '2026-11-09T10:00:00Z', false),
        ],
        running: [],
        recent: [],
      },
      myTasks: [task('t1', 'open', '2026-11-12'), task('t2', 'completed')],
    },
    NOW,
  );

const many = () =>
  homePageFixture(
    {
      ledger: {
        approvals: [
          draft('d1', 'grants', '2026-11-03T10:00:00Z'),
          draft('d2', 'donors', '2026-11-04T10:00:00Z'),
          draft('d3', 'grants', '2026-11-05T10:00:00Z'),
        ],
        running: [],
        recent: [],
      },
      myTasks: [task('t1', 'open', '2026-11-12'), task('t2', 'open', '2026-11-13')],
    },
    NOW,
  );

function mockMatchMedia(matches: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

beforeEach(() => {
  // The face dates the oldest item against the clock, so the clock is pinned.
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  setActiveTab.mockReset();
  ledger.mockReturnValue({ needsApproval: [], loading: false, error: false, refetch: vi.fn() });
  mockMatchMedia(false);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('waiting card', () => {
  it('is Home-owned, 2x1 to 4x2, in at 2x2, in a group every tier sees in full', () => {
    expect(waitingCard).toMatchObject({
      key: 'waiting',
      page: 'home',
      group: 'programs',
      fixed: false,
      minSize: { colSpan: 2, rowSpan: 1 },
      maxSize: { colSpan: 4, rowSpan: 2 },
      defaultSize: { colSpan: 2, rowSpan: 2 },
    });
    expect(waitingModule.viewOnly).toBeUndefined();
  });

  it('reads the frame state from the page reads', () => {
    const loading = homePageFixture({
      reads: { ...homePageFixture().reads, ledger: { state: 'loading', error: null } },
    });
    expect(
      renderHook(waitingModule.useCardState, { wrapper: wrap(loading) }).result.current,
    ).toEqual({
      status: 'loading',
    });
    const retry = vi.fn();
    const failed = homePageFixture({
      retry,
      reads: { ...homePageFixture().reads, myTasks: { state: 'failed', error: 'x' } },
    });
    const state = renderHook(waitingModule.useCardState, { wrapper: wrap(failed) }).result.current;
    expect(state.status).toBe('error');
    if (state.status === 'error') state.retry();
    expect(retry).toHaveBeenCalledTimes(1);
    expect(
      renderHook(waitingModule.useCardState, { wrapper: wrap(full()) }).result.current,
    ).toEqual({
      status: 'ready',
    });
  });

  it('draws the ranked waiting items via ActionsStencil across wide, large, 1x1, stale, and phone', () => {
    const open = vi.fn();
    const { rerender } = render(
      <CardFace module={waitingModule} slot={slotAt('wide')} open={open} />,
      { wrapper: wrap(many()) },
    );

    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('waiting on you')).toBeInTheDocument();
    const wideList = screen.getByRole('list', { name: '5 waiting on you' });
    expect(wideList.children).toHaveLength(2);
    expect(screen.queryByRole('list', { name: 'Where the work is' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Draft d3/ }));
    expect(open).toHaveBeenCalledWith({ item: 'approval-d3' });

    rerender(<CardFace module={waitingModule} slot={slotAt('large', 'full', 4, 2)} open={open} />);
    const largeList = screen.getByRole('list', { name: '5 waiting on you' });
    expect(largeList.children).toHaveLength(4);
    expect(screen.getByRole('button', { name: 'Review all' })).toBeInTheDocument();

    rerender(<CardFace module={waitingModule} slot={slotAt('1x1', 'full', 1, 1)} open={open} />);
    expect(screen.getByRole('list', { name: '5 waiting on you' }).children).toHaveLength(1);

    rerender(
      <CardFace module={waitingModule} slot={slotAt('large', 'full', 2, 2)} stale open={open} />,
    );
    expect(screen.getByRole('list', { name: '5 waiting on you' }).children).toHaveLength(3);

    mockMatchMedia(true);
    rerender(<CardFace module={waitingModule} slot={slotAt('1x1', 'full', 1, 1)} open={open} />);
    expect(screen.queryByRole('list', { name: '5 waiting on you' })).toBeNull();
  });

  it('draws totals only on summary visibility and omits item titles', () => {
    render(<CardFace module={waitingModule} slot={slotAt('large', 'summary')} open={vi.fn()} />, {
      wrapper: wrap(full()),
    });
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.queryByText('Draft d1')).toBeNull();
    expect(screen.queryByText('Task t1')).toBeNull();
  });

  it('draws confirmed zero and leadership note in words when nothing waits on the viewer', () => {
    const leadershipOnly = homePageFixture(
      {
        ledger: {
          approvals: [draft('d2', 'donors', '2026-11-09T10:00:00Z', false)],
          running: [],
          recent: [],
        },
      },
      NOW,
    );
    render(<CardFace module={waitingModule} slot={slotAt('large')} />, {
      wrapper: wrap(leadershipOnly),
    });
    expect(screen.getByText('0')).toBeInTheDocument();
    expect(
      screen.getByText(
        'Nothing is waiting on you. Leadership decides 1 Phil draft. You can read it.',
      ),
    ).toBeInTheDocument();
  });

  it('renders the expanded action-queue stencil with Phil drafts and open teammate tasks', async () => {
    expect(waitingModule.expanded?.kind).toBe('action-queue');
    if (!waitingModule.expanded) throw new Error('expected expanded stencil');
    const collapse = vi.fn();
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: waitingCard,
      page: 'home',
      visibility: 'full',
      collapse,
      open,
    };
    render(
      <ExpandedStencilSurface
        stencil={waitingModule.expanded}
        context={ctx}
        title={waitingCard.title}
        icon={waitingModule.icon}
        page="home"
      />,
      { wrapper: wrap(full()) },
    );
    expect(screen.getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(screen.getByText('Draft d1')).toBeInTheDocument();
    expect(screen.getByText('Task t1')).toBeInTheDocument();
    expect(screen.getByText('Due 2026-11-12')).toBeInTheDocument();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open Grants' }));
    });
    expect(setActiveTab).toHaveBeenCalledWith('grants');
    expect(collapse).toHaveBeenCalledTimes(1);

    const ledgerBtns = screen.getAllByRole('button', { name: 'Open Phil ledger' });
    expect(ledgerBtns.length).toBeGreaterThanOrEqual(2);
    await act(async () => {
      fireEvent.click(ledgerBtns[0]);
    });
    expect(setActiveTab).toHaveBeenCalledWith('home:phil');
    await act(async () => {
      fireEvent.click(ledgerBtns[1]);
    });
    expect(setActiveTab).toHaveBeenLastCalledWith('home:phil');
  });

  it('normalizes retired trail, tasks, board, and volunteers tab targets to live routes', () => {
    expect(resolveWaitingTabTarget('trail')).toBe('home:phil');
    expect(resolveWaitingTabTarget('tasks')).toBe('home:phil');
    expect(resolveWaitingTabTarget('board')).toBe('home:phil');
    expect(resolveWaitingTabTarget(null)).toBe('home:phil');
    expect(resolveWaitingTabTarget('volunteers')).toBe('team');
    expect(resolveWaitingTabTarget('volunteers:vol-people')).toBe('team');
    expect(resolveWaitingTabTarget('grants')).toBe('grants');
  });

  it('says when nothing is waiting, and when the tasks could not be read', () => {
    if (!waitingModule.expanded) throw new Error('expected expanded stencil');
    const ctx: ExpandedStencilContext = {
      card: waitingCard,
      page: 'home',
      visibility: 'full',
      collapse: vi.fn(),
      open: vi.fn(),
    };
    const { rerender } = render(
      <ExpandedStencilSurface
        stencil={waitingModule.expanded}
        context={ctx}
        title={waitingCard.title}
        icon={waitingModule.icon}
        page="home"
      />,
      { wrapper: wrap(homePageFixture()) },
    );
    expect(screen.getByText('Nothing is waiting on you.')).toBeInTheDocument();
    const failed = homePageFixture({
      reads: { ...homePageFixture().reads, myTasks: { state: 'failed', error: 'x' } },
    });
    rerender(
      <HomePageDataValue value={failed}>
        <ExpandedStencilSurface
          stencil={waitingModule.expanded}
          context={ctx}
          title={waitingCard.title}
          icon={waitingModule.icon}
          page="home"
        />
      </HomePageDataValue>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Could not load the tasks given to you.');
  });
});
