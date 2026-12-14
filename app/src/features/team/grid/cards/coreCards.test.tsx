import type { ReactNode } from 'react';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
} from '@features/widgets';

vi.mock('../../internal/components/DirectorySubtab', () => ({
  default: (p: { onShowStaff?: () => void; table?: string }) => (
    <div data-testid="mock-directory-subtab">
      <span>{p.table}</span>
      <button type="button" onClick={p.onShowStaff}>
        Show staff
      </button>
    </div>
  ),
}));

vi.mock('../../internal/components/routing/RoutingSubtab', () => ({
  RoutingSubtab: (p: { onShowStaff: () => void }) => (
    <button type="button" onClick={p.onShowStaff}>
      Change roles in Staffing
    </button>
  ),
}));

vi.mock('../../internal/components/board/BoardSubtab', () => ({
  BoardSubtab: (p: { onShowRouting: () => void }) => (
    <button type="button" onClick={p.onShowRouting}>
      Open routing
    </button>
  ),
}));

import { TeamPageDataValue } from '../data/TeamPageDataProvider';
import { readOf, type TeamPageData } from '../data/teamPageData';
import { TEAM_FIXTURE_NOW, teamPageFixture } from '../data/teamPageFixture';
import { OUTBOUND_UNKNOWN } from './boardFace';
import {
  BOARD_CARD,
  LEADERSHIP_CARD,
  ROUTING_CARD,
  SETTINGS_ORG_PROFILE_TAB,
  STAFF_CARD,
  TeamPageDoorsProvider,
  faceToCardState,
  type TeamPageDoors,
} from './coreCards';
import { ROSTER_EMPTY } from './staffFace';

function makeSlot(
  mod: CardModule,
  sizeClass: CardSizeClass = 'large',
  visibility: CardSlot['visibility'] = 'full',
  cols = sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
  rows = sizeClass === '1x1' || sizeClass === 'wide' ? 1 : 2,
  overrides: Partial<Pick<CardSlot, 'lifted'>> & { arranging?: boolean } = {},
): CardSlot {
  return {
    card: mod.card,
    visibility,
    savedSize: cardSize(cols, rows),
    size: cardSize(cols, rows),
    sizeClass,
    lifted: overrides.lifted ?? false,
    controls: {
      arranging: overrides.arranging ?? false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
  };
}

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

function Harness(props: { data: TeamPageData; doors?: TeamPageDoors; children: ReactNode }) {
  const defaultDoors: TeamPageDoors = {
    nonprofit: { id: props.data.nonprofitId, name: 'Harbor Arts' },
    isOwner: true,
    volunteers: [],
    onRefresh: vi.fn(),
    initialVolunteersBody: 'overview',
    onNavigateTab: vi.fn(),
  };
  return (
    <TeamPageDataValue value={props.data}>
      <TeamPageDoorsProvider value={props.doors ?? defaultDoors}>
        {props.children}
      </TeamPageDoorsProvider>
    </TeamPageDataValue>
  );
}

describe('coreCards', () => {
  beforeEach(() => {
    mockMatchMedia(false);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(TEAM_FIXTURE_NOW);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('defines resizable stencil team-page cards with summary support and [1x1, 2x1, 2x2] presets', () => {
    for (const mod of [BOARD_CARD, ROUTING_CARD, STAFF_CARD, LEADERSHIP_CARD]) {
      expect(mod.card.page).toBe('team');
      expect(mod.card.fixed).toBe(false);
      expect(mod.card.hasSummaryFace).toBe(true);
      expect(mod.card.minSize).toEqual(cardSize(1, 1));
      expect(mod.card.maxSize).toEqual(cardSize(4, 2));
      expect(mod.card.presets).toEqual([cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)]);
      expect('stencil' in mod).toBe(true);
    }
    expect(BOARD_CARD.card.defaultSize).toEqual(cardSize(2, 2));
    expect(ROUTING_CARD.card.defaultSize).toEqual(cardSize(2, 2));
    expect(STAFF_CARD.card.defaultSize).toEqual(cardSize(2, 1));
    expect(LEADERSHIP_CARD.card.defaultSize).toEqual(cardSize(2, 1));
  });

  it('maps FaceModel states to CardState honestly, preserving retry on failure', () => {
    const retry = vi.fn();
    expect(faceToCardState({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    const open = vi.fn();
    const door = { title: 'Nothing yet', action: { label: 'Open it', onClick: open } };
    expect(faceToCardState({ state: 'empty', sentence: 'Nothing yet.' }, retry, door)).toEqual({
      status: 'empty',
      title: 'Nothing yet',
      message: 'Nothing yet.',
      action: door.action,
    });
    expect(faceToCardState({ state: 'ready', count: 3 }, retry)).toEqual({ status: 'ready' });
    const failed = faceToCardState({ state: 'failed', sentence: 'Down' }, retry);
    expect(failed.status).toBe('error');
    if (failed.status === 'error') failed.retry();
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('renders Board pipeline via CardFace with stage target clicks and expanded dossier-split contract', () => {
    const fixture = teamPageFixture({ pendingOutbound: null });
    const open = vi.fn();
    render(
      <Harness data={fixture}>
        <CardFace module={BOARD_CARD} slot={makeSlot(BOARD_CARD, 'large')} open={open} />
      </Harness>,
    );
    expect(screen.getByText(`1 of 2 waits on you · ${OUTBOUND_UNKNOWN}`)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Waiting for approval/ }));
    expect(open).toHaveBeenCalledWith({ category: 'waiting' });
    expect(BOARD_CARD.expanded?.kind).toBe('dossier-split');
    expect(BOARD_CARD.Popup).toBeUndefined();
  });

  it('surfaces error with retry instead of empty zero when board has 0 items and outbound failed (DR-006)', () => {
    const retry = vi.fn();
    const emptyBoardUnknownOutbound = teamPageFixture({
      board: { tasks: [], workItems: [] },
      pendingOutbound: null,
      retry,
    });

    function BoardFrameProbe(props: { sizeClass: CardSizeClass; cols: number; rows: number }) {
      const state = BOARD_CARD.useCardState();
      return (
        <CardFrame
          icon={BOARD_CARD.icon}
          slot={makeSlot(BOARD_CARD, props.sizeClass, 'full', props.cols, props.rows)}
          state={state}
          onOpen={vi.fn()}
        >
          <CardFace
            module={BOARD_CARD}
            slot={makeSlot(BOARD_CARD, props.sizeClass, 'full', props.cols, props.rows)}
            open={vi.fn()}
          />
        </CardFrame>
      );
    }

    for (const [sizeClass, cols, rows] of [
      ['1x1', 1, 1],
      ['wide', 2, 1],
      ['tall', 1, 2],
      ['large', 2, 2],
    ] as const) {
      const view = render(
        <Harness data={emptyBoardUnknownOutbound}>
          <BoardFrameProbe sizeClass={sizeClass} cols={cols} rows={rows} />
        </Harness>,
      );
      expect(view.container.querySelector('[data-zero="true"]')).toBeNull();
      expect(screen.queryByText('Nothing on the board yet.')).toBeNull();
      expect(screen.getByRole('alert')).toHaveTextContent('Board could not load.');
      fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
      view.unmount();
    }
    expect(retry).toHaveBeenCalledTimes(4);

    // Partial success: board has > 0 items while outbound failed -> keeps board stages + note.
    const partialBoard = teamPageFixture({ pendingOutbound: null });
    function PartialProbe() {
      const state = BOARD_CARD.useCardState();
      return (
        <CardFrame
          icon={BOARD_CARD.icon}
          slot={makeSlot(BOARD_CARD, 'large')}
          state={state}
          onOpen={vi.fn()}
        >
          <CardFace module={BOARD_CARD} slot={makeSlot(BOARD_CARD, 'large')} open={vi.fn()} />
        </CardFrame>
      );
    }
    const partialView = render(
      <Harness data={partialBoard}>
        <PartialProbe />
      </Harness>,
    );
    expect(partialView.container.querySelector('[data-zero="true"]')).toBeNull();
    expect(screen.getByText('Proposed by Phil')).toBeInTheDocument();
    expect(screen.getByText(`1 of 2 waits on you · ${OUTBOUND_UNKNOWN}`)).toBeInTheDocument();
    partialView.unmount();
  });

  it('renders Routing roster via CardFace with vacant-first sorting, item clicks, and expanded kanban-board contract', () => {
    const fixture = teamPageFixture();
    const open = vi.fn();
    render(
      <Harness data={fixture}>
        <CardFace module={ROUTING_CARD} slot={makeSlot(ROUTING_CARD, 'large')} open={open} />
      </Harness>,
    );
    expect(screen.getByText('9')).toBeInTheDocument();
    expect(screen.getByText('routed, 1 of 7 seat vacant')).toBeInTheDocument();
    expect(screen.getAllByText('Seat vacant').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Leo Park · Program director')).toBeInTheDocument();
    expect(screen.getByText('Below floor')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Confirm a volunteer enquiry/ }));
    expect(open).toHaveBeenCalledWith({ item: 'volunteers.approvals' });
    expect(ROUTING_CARD.expanded?.kind).toBe('kanban-board');
    expect(ROUTING_CARD.Popup).toBeUndefined();
  });

  it('renders Staff figure via CardFace and reports empty state without claiming zero', () => {
    const fixture = teamPageFixture();
    const open = vi.fn();
    render(
      <Harness data={fixture}>
        <CardFace module={STAFF_CARD} slot={makeSlot(STAFF_CARD, 'wide')} open={open} />
      </Harness>,
    );
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByText('of 6 people')).toBeInTheDocument();
    expect(screen.getByText('3 of 5 can approve')).toBeInTheDocument();
    expect(screen.getByText('3 can approve. 1 invite is pending.')).toBeInTheDocument();
    expect(STAFF_CARD.expanded?.kind).toBe('creator-studio');
    expect(STAFF_CARD.Popup).toBeUndefined();

    const emptyState = renderHook(() => STAFF_CARD.useCardState(), {
      wrapper: ({ children }) => <Harness data={teamPageFixture({ team: [] })}>{children}</Harness>,
    }).result.current;
    expect(emptyState).toMatchObject({ status: 'empty', message: ROSTER_EMPTY });
  });

  it('renders Leadership roster with humanized IRS 990 source, hidden gate, and expanded dossier-split contract', () => {
    const fixture = teamPageFixture();
    const open = vi.fn();
    const onNavigateTab = vi.fn();
    const doors: TeamPageDoors = {
      nonprofit: { id: 'org-fixture', name: 'Harbor Arts' },
      isOwner: true,
      volunteers: [],
      onRefresh: vi.fn(),
      initialVolunteersBody: 'overview',
      onNavigateTab,
    };
    render(
      <Harness data={fixture} doors={doors}>
        <CardFace module={LEADERSHIP_CARD} slot={makeSlot(LEADERSHIP_CARD, 'wide')} open={open} />
      </Harness>,
    );
    expect(screen.getByText('of 2 seats on record')).toBeInTheDocument();
    expect(screen.getAllByText('Maya Ortiz').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('From IRS 990').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/irs_990/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Grace Okafor/ }));
    expect(open).toHaveBeenCalledWith({ item: 'chairperson' });
    expect(LEADERSHIP_CARD.expanded?.kind).toBe('dossier-split');
    expect(LEADERSHIP_CARD.Popup).toBeUndefined();
    expect(SETTINGS_ORG_PROFILE_TAB).toBe('settings:org-profile');

    const hiddenState = renderHook(() => LEADERSHIP_CARD.useCardState(), {
      wrapper: ({ children }) => (
        <Harness
          data={teamPageFixture({
            orgRecordVisible: false,
            orgFacts: null,
            reads: { ...fixture.reads, orgRecord: readOf(false, null) },
          })}
        >
          {children}
        </Harness>
      ),
    }).result.current;
    expect(hiddenState).toMatchObject({
      status: 'empty',
      title: 'Leadership record is off',
    });
  });

  it.each([
    ['1x1', 1, 1],
    ['wide', 2, 1],
    ['wide', 4, 1],
    ['tall', 1, 2],
    ['large', 2, 2],
  ] as const)('renders core cards cleanly at %s (%sx%s) span', (sizeClass, cols, rows) => {
    const data = teamPageFixture();
    const view = render(
      <Harness data={data}>
        <CardFace
          module={BOARD_CARD}
          slot={makeSlot(BOARD_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
        <CardFace
          module={ROUTING_CARD}
          slot={makeSlot(ROUTING_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
        <CardFace
          module={STAFF_CARD}
          slot={makeSlot(STAFF_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
        <CardFace
          module={LEADERSHIP_CARD}
          slot={makeSlot(LEADERSHIP_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText('Proposed by Phil')).toBeInTheDocument();
    expect(screen.getByText('routed, 1 of 7 seat vacant')).toBeInTheDocument();
    expect(screen.getByText('of 6 people')).toBeInTheDocument();
    expect(screen.getByText('of 2 seats on record')).toBeInTheDocument();
    view.unmount();
  });

  it('enforces summary privacy, arranging/lifted rest state, phone and stale tight layouts, and CardFrame states', () => {
    const data = teamPageFixture({ pendingOutbound: null });

    const summaryView = render(
      <Harness data={data}>
        <CardFace
          module={BOARD_CARD}
          slot={makeSlot(BOARD_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={ROUTING_CARD}
          slot={makeSlot(ROUTING_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={STAFF_CARD}
          slot={makeSlot(STAFF_CARD, 'wide', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={LEADERSHIP_CARD}
          slot={makeSlot(LEADERSHIP_CARD, 'wide', 'summary')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText('1 of 2 waits on you · Totals only.')).toBeInTheDocument();
    expect(
      screen.getByText('3 can approve. 1 invite is pending. Totals only.'),
    ).toBeInTheDocument();
    expect(screen.getAllByText('Totals only.').length).toBe(2);
    expect(screen.queryByText(/Leo Park/)).toBeNull();
    expect(screen.queryByText(/Maya Ortiz/)).toBeNull();
    expect(screen.queryByText(/Grace Okafor/)).toBeNull();
    expect(screen.queryByText(OUTBOUND_UNKNOWN)).toBeNull();
    summaryView.unmount();

    const arrangingView = render(
      <Harness data={data}>
        <CardFace
          module={ROUTING_CARD}
          slot={makeSlot(ROUTING_CARD, 'wide', 'full', 2, 1, { arranging: true, lifted: true })}
        />
      </Harness>,
    );
    expect(screen.queryByRole('button', { name: /Confirm a volunteer enquiry/ })).toBeNull();
    arrangingView.unmount();

    mockMatchMedia(true);
    const phoneView = render(
      <Harness data={data}>
        <CardFace
          module={ROUTING_CARD}
          slot={makeSlot(ROUTING_CARD, '1x1', 'full', 1, 1)}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.queryByRole('list')).toBeNull();
    phoneView.unmount();
    mockMatchMedia(false);

    const staleView = render(
      <Harness data={data}>
        <CardFace
          module={STAFF_CARD}
          slot={makeSlot(STAFF_CARD, '1x1', 'full', 1, 1)}
          stale
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(staleView.container.querySelector('[data-tight="true"]')).toBeInTheDocument();
    staleView.unmount();

    const retry = vi.fn();
    const connectSpy = vi.fn();
    const frameView = render(
      <Harness data={data}>
        <CardFrame
          icon={BOARD_CARD.icon}
          slot={makeSlot(BOARD_CARD)}
          state={{ status: 'loading' }}
        />
        <CardFrame
          icon={ROUTING_CARD.icon}
          slot={makeSlot(ROUTING_CARD)}
          state={{ status: 'error', retry }}
        />
        <CardFrame
          icon={LEADERSHIP_CARD.icon}
          slot={makeSlot(LEADERSHIP_CARD)}
          state={{
            status: 'not-connected',
            source: 'IRS 990',
            action: { label: 'Connect IRS 990', onClick: connectSpy },
          }}
        />
        <CardFrame
          icon={STAFF_CARD.icon}
          slot={makeSlot(STAFF_CARD)}
          state={{ status: 'ready', stale: { updated: '3 days ago', refresh: retry } }}
        >
          <CardFace module={STAFF_CARD} slot={makeSlot(STAFF_CARD, 'wide')} open={vi.fn()} />
        </CardFrame>
      </Harness>,
    );
    expect(screen.getByLabelText('Loading Board')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Routing could not load.');
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /Connect IRS 990/ })).toBeNull();
    expect(screen.getByText(/Last updated 3 days ago/)).toBeInTheDocument();
    frameView.unmount();
  });
});
