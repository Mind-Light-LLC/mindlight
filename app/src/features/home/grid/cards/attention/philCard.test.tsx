import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AgentTaskRecord } from '@features/agent-tasks';
import { CardFace, ExpandedStencilSurface } from '@features/widgets';
import type { CardSlot, CardSizeClass, ExpandedStencilContext } from '@features/widgets';
import type { HomePageData } from '../../data/HomePageDataProvider';
import { HomePageDataValue } from '../../data/HomePageDataProvider';
import { homePageFixture } from '../../data/homePageFixture';
import { HomeShellProvider } from '../../homeShell';

vi.mock('@features/agent-tasks', () => ({
  workspaceLabelForTab: (tab: string) => (tab === 'grants' ? 'Grants' : 'Phil'),
}));

import { philCard, philModule, philViewOnly } from './philCard';

const NOW = new Date('2026-11-10T12:00:00Z');
const record = (id: string, over: Partial<AgentTaskRecord>) =>
  ({
    id,
    title: `Run ${id}`,
    workspaceTabId: 'grants',
    description: 'Found three matches.',
    ...over,
  }) as AgentTaskRecord;
const RUNNING = record('r', { status: 'running', createdAt: '2026-11-10T09:00:00Z' });
const DONE = record('d', {
  status: 'done',
  resolution: 'executed',
  resolvedAt: '2026-11-09T09:00:00Z',
});
const FAILED = record('f', {
  status: 'done',
  resolution: 'failed',
  resolvedAt: '2026-11-08T09:00:00Z',
  failureNote: 'Timed out.',
});

const slotAt = (sizeClass: CardSizeClass): CardSlot => ({
  card: philCard,
  visibility: 'full',
  savedSize: philCard.defaultSize,
  size: philCard.defaultSize,
  sizeClass,
  lifted: false,
  controls: { arranging: false, busy: null, handle: null, onNextSize: null, onCornerDown: null },
});

function wrap(data: HomePageData) {
  return ({ children }: { children: ReactNode }) => (
    <HomeShellProvider value={{ setActiveTab: vi.fn(), userId: 'u-1' }}>
      <HomePageDataValue value={data}>{children}</HomePageDataValue>
    </HomeShellProvider>
  );
}

const ran = () =>
  homePageFixture({ ledger: { approvals: [], running: [RUNNING], recent: [DONE, FAILED] } }, NOW);

describe('phil card', () => {
  // The face's seven-day window runs from the clock, so the clock is pinned.
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOW }));
  afterEach(() => vi.useRealTimers());

  it('is Home-owned, 2x1 to 2x2, in at 2x1, in a group every tier sees in full', () => {
    expect(philCard).toMatchObject({
      key: 'phil',
      page: 'home',
      group: 'programs',
      minSize: { colSpan: 2, rowSpan: 1 },
      maxSize: { colSpan: 2, rowSpan: 2 },
      defaultSize: { colSpan: 2, rowSpan: 1 },
    });
  });

  it('is view-only, naming leadership, for a person who may not decide drafts', () => {
    expect(philViewOnly({ tier: 0, role: 'founder' })).toBeNull();
    expect(philViewOnly({ tier: 1, role: 'admin' })).toBeNull();
    expect(philViewOnly({ tier: 4, role: 'staff' })).toBe('Leadership');
    expect(philViewOnly({ tier: 99, role: null })).toBe('Leadership');
    expect(philModule.viewOnly).toBe(philViewOnly);
  });

  it('reads the frame state from the ledger read, empty when Phil has never run', () => {
    expect(
      renderHook(philModule.useCardState, { wrapper: wrap(homePageFixture()) }).result.current,
    ).toMatchObject({
      status: 'empty',
      title: 'Phil has not run yet',
      message: 'Finished drafts and jobs Phil carries out for this organization show up here.',
      action: { label: 'Ask Phil to start' },
    });
    expect(renderHook(philModule.useCardState, { wrapper: wrap(ran()) }).result.current).toEqual({
      status: 'ready',
    });
  });

  it('draws the runs in seven days through the actions stencil at wide and large sizes', () => {
    const { rerender } = render(<CardFace module={philModule} slot={slotAt('wide')} />, {
      wrapper: wrap(ran()),
    });
    expect(screen.getByText('Run r')).toBeInTheDocument();
    expect(screen.getByText('Running')).toBeInTheDocument();
    expect(screen.getByText('Run d')).toBeInTheDocument();
    expect(screen.getByText('Done')).toBeInTheDocument();

    rerender(
      <CardFace
        module={philModule}
        slot={{ ...slotAt('large'), size: { colSpan: 2, rowSpan: 2 } }}
      />,
    );
    expect(screen.getByText('Run f')).toBeInTheDocument();
    expect(screen.getByText('Failed')).toBeInTheDocument();

    const calm = homePageFixture(
      {
        ledger: {
          approvals: [record('pending', { status: 'needs_approval', resolution: null })],
          running: [],
          recent: [],
        },
      },
      NOW,
    );
    rerender(
      <HomePageDataValue value={calm}>
        <CardFace module={philModule} slot={slotAt('wide')} />
      </HomePageDataValue>,
    );
    expect(screen.getByText('Nothing ran in the last seven days.')).toBeInTheDocument();
  });

  it('renders the expanded graph-explorer stencil with stacked bars, lens filters, and wired actions', () => {
    expect(philModule.expanded?.kind).toBe('graph-explorer');
    expect(philModule.expanded?.shape).toBe('wide');
    if (!philModule.expanded) throw new Error('expected expanded stencil');
    const collapse = vi.fn();
    const open = vi.fn();
    const ctx: ExpandedStencilContext = {
      card: philCard,
      page: 'home',
      visibility: 'full',
      collapse,
      open,
    };
    render(
      <ExpandedStencilSurface
        stencil={philModule.expanded}
        context={ctx}
        title={philCard.title}
        icon={philModule.icon}
        page="home"
      />,
      { wrapper: wrap(ran()) },
    );
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();
    expect(screen.getAllByText('Run r').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Completed' }));
    expect(screen.getAllByText('Run d').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'By workspace' }));
    expect(screen.getByText('Grants')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Waiting on you' }));
    expect(open).toHaveBeenCalledWith('waiting');
  });
});
