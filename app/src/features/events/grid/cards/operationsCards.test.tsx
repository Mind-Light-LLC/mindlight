import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  ExpandedStencilSurface,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { DASHBOARD_NAV_EVENT } from '@lib/dashboardNavigation';
import { readOf, type EventsPageData } from '../data/eventsPageData';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW, SHOWCASE } from '../data/eventsPageFixture';

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => ({ events: [], rsvps: [], tickets: [], volunteers: [] }),
}));
vi.mock('../../useCanManageEvent', () => ({
  useCanManageEvent: () => true,
}));

import { EventsCardDoorsProvider, type EventsCardDoors } from './primaryCards';
import { ATTENDANCE_CARD, AUCTION_CARD, COLLATERAL_CARD } from './operationsCards';

function makeSlot(
  mod: CardModule,
  sizeClass: CardSizeClass = 'wide',
  visibility: CardSlot['visibility'] = 'full',
  cols = sizeClass === '1x1' || sizeClass === 'tall' ? 1 : 2,
  rows = sizeClass === '1x1' || sizeClass === 'wide' ? 1 : 2,
): CardSlot {
  return {
    card: mod.card,
    visibility,
    savedSize: cardSize(cols, rows),
    size: cardSize(cols, rows),
    sizeClass,
    lifted: false,
    controls: {
      arranging: false,
      busy: null,
      handle: null,
      onNextSize: null,
      onCornerDown: null,
    },
  };
}

function Harness(props: { data: EventsPageData; doors?: EventsCardDoors; children: ReactNode }) {
  return (
    <EventsPageDataValue value={props.data}>
      <EventsCardDoorsProvider value={{ now: FIXTURE_NOW, ...props.doors }}>
        {props.children}
      </EventsCardDoorsProvider>
    </EventsPageDataValue>
  );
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

beforeEach(() => {
  mockMatchMedia(false);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('operationsCards', () => {
  it('defines operations stencil cards on events with resizable presets and summary support', () => {
    expect(AUCTION_CARD.card.defaultSize).toEqual(cardSize(2, 2));
    expect(ATTENDANCE_CARD.card.defaultSize).toEqual(cardSize(2, 1));
    expect(COLLATERAL_CARD.card.defaultSize).toEqual(cardSize(2, 1));
    for (const mod of [AUCTION_CARD, ATTENDANCE_CARD, COLLATERAL_CARD]) {
      expect(mod.card.page).toBe('events');
      expect(mod.card.group).toBe('programs');
      expect(mod.card.fixed).toBe(false);
      expect(mod.card.hasSummaryFace).toBe(true);
      expect(mod.card.minSize).toEqual(cardSize(1, 1));
      expect(mod.card.maxSize).toEqual(cardSize(4, 2));
      expect(mod.card.presets).toEqual([cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)]);
      expect('stencil' in mod).toBe(true);
    }
  });

  it('renders AUCTION_CARD, ATTENDANCE_CARD, and COLLATERAL_CARD via CardFace and expanded surfaces', () => {
    const data = eventsPageFixture();
    const collapse = vi.fn();
    const open = vi.fn();
    const onOpenCard = vi.fn();
    const ctxFor = (
      mod: CardModule,
      initialFilter?: ExpandedStencilContext['initialFilter'],
    ): ExpandedStencilContext => ({
      card: mod.card,
      page: 'events',
      visibility: 'full',
      initialFilter,
      collapse,
      open,
    });
    const States = () => (
      <div data-testid="ops-states">
        {[
          AUCTION_CARD.useCardState().status,
          ATTENDANCE_CARD.useCardState().status,
          COLLATERAL_CARD.useCardState().status,
        ].join(':')}
      </div>
    );

    render(
      <Harness data={data} doors={{ auctionFocusEventId: SHOWCASE, onOpenCard }}>
        <States />
        <CardFace module={AUCTION_CARD} slot={makeSlot(AUCTION_CARD, 'large')} open={open} />
        <ExpandedStencilSurface
          stencil={AUCTION_CARD.expanded!}
          context={ctxFor(AUCTION_CARD, { category: 'active' })}
          title={AUCTION_CARD.card.title}
          icon={AUCTION_CARD.icon}
          page="events"
          motion="settled"
        />
        <CardFace module={ATTENDANCE_CARD} slot={makeSlot(ATTENDANCE_CARD, 'wide')} open={open} />
        <ExpandedStencilSurface
          stencil={ATTENDANCE_CARD.expanded!}
          context={ctxFor(ATTENDANCE_CARD)}
          title={ATTENDANCE_CARD.card.title}
          icon={ATTENDANCE_CARD.icon}
          page="events"
          motion="settled"
        />
        <CardFace module={COLLATERAL_CARD} slot={makeSlot(COLLATERAL_CARD, 'large')} open={open} />
        <ExpandedStencilSurface
          stencil={COLLATERAL_CARD.expanded!}
          context={ctxFor(COLLATERAL_CARD)}
          title={COLLATERAL_CARD.card.title}
          icon={COLLATERAL_CARD.icon}
          page="events"
          motion="settled"
        />
      </Harness>,
    );

    expect(screen.getByTestId('ops-states')).toHaveTextContent('ready:ready:ready');
    expect(screen.getByTestId('expanded-kanban-board')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-action-queue')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-media-gallery')).toBeInTheDocument();
    expect(screen.getAllByText('Program, 4 pages').length).toBeGreaterThanOrEqual(1);

    fireEvent.click(screen.getByRole('button', { name: /Draft/ }));
    expect(open).toHaveBeenCalledWith({ category: 'draft' });

    const startBtn = screen.getByRole('button', { name: 'Open print kit' });
    expect(startBtn).toHaveAttribute('data-weight', 'solid');
    fireEvent.click(startBtn);
    expect(onOpenCard).toHaveBeenCalledWith('collateral');
  });

  it('falls back to dashboard tab navigation when onOpenCard is absent on COLLATERAL_CARD', () => {
    const data = eventsPageFixture();
    const open = vi.fn();
    const navEvents: unknown[] = [];
    const onNav = (e: Event) => navEvents.push((e as CustomEvent).detail);
    window.addEventListener(DASHBOARD_NAV_EVENT, onNav);
    try {
      render(
        <Harness data={data}>
          <CardFace module={COLLATERAL_CARD} slot={makeSlot(COLLATERAL_CARD, 'wide')} open={open} />
        </Harness>,
      );
      fireEvent.click(screen.getByRole('button', { name: 'Open print kit' }));
      expect(open).not.toHaveBeenCalled();
      expect(navEvents).toHaveLength(1);
    } finally {
      window.removeEventListener(DASHBOARD_NAV_EVENT, onNav);
    }
  });

  it('reports error and empty card states when reads fail or are empty', () => {
    const failed = eventsPageFixture({
      events: [],
      auctionItems: null,
      reads: {
        workspace: readOf(false, null),
        ticketTypes: readOf(false, null),
        auction: readOf(false, 'Auction failed'),
        grantDates: readOf(false, null),
        financeDates: readOf(false, null),
      },
    });
    const States = () => (
      <div data-testid="ops-states">
        {[
          AUCTION_CARD.useCardState().status,
          ATTENDANCE_CARD.useCardState().status,
          COLLATERAL_CARD.useCardState().status,
        ].join(':')}
      </div>
    );

    render(
      <Harness data={failed} doors={{ onCreateEvent: vi.fn() }}>
        <States />
      </Harness>,
    );

    expect(screen.getByTestId('ops-states')).toHaveTextContent('error:empty:empty');
  });

  it.each([
    ['1x1', 1, 1],
    ['wide', 2, 1],
    ['wide', 4, 1],
    ['tall', 1, 2],
    ['large', 2, 2],
  ] as const)(
    'renders operations cards cleanly across %s (%sx%s), stale, phone, and summary',
    (sizeClass, cols, rows) => {
      const data = eventsPageFixture();
      const view = render(
        <Harness data={data}>
          <CardFace
            module={AUCTION_CARD}
            slot={makeSlot(AUCTION_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
          <CardFace
            module={ATTENDANCE_CARD}
            slot={makeSlot(ATTENDANCE_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
          <CardFace
            module={COLLATERAL_CARD}
            slot={makeSlot(COLLATERAL_CARD, sizeClass, 'full', cols, rows)}
            open={vi.fn()}
          />
        </Harness>,
      );
      expect(screen.getByText('Draft')).toBeInTheDocument();
      expect(screen.getByText('of 160 on the guest list')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Open print kit' })).toBeInTheDocument();
      view.unmount();
    },
  );

  it('enforces summary privacy and tight 1-row stale rendering', () => {
    const data = eventsPageFixture();
    const summaryView = render(
      <Harness data={data}>
        <CardFace
          module={AUCTION_CARD}
          slot={makeSlot(AUCTION_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={ATTENDANCE_CARD}
          slot={makeSlot(ATTENDANCE_CARD, 'wide', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={COLLATERAL_CARD}
          slot={makeSlot(COLLATERAL_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getByText('5 lots across 3 stages. Totals only.')).toBeInTheDocument();
    expect(screen.getByText('Totals only.')).toBeInTheDocument();
    expect(screen.getByText('4 print pieces ready. Totals only.')).toBeInTheDocument();
    expect(screen.queryByText(/Spring Apprentice Showcase/)).toBeNull();
    expect(screen.queryByText(/95-0000000/)).toBeNull();
    summaryView.unmount();

    mockMatchMedia(true);
    const stalePhoneView = render(
      <Harness data={data}>
        <CardFace
          module={COLLATERAL_CARD}
          slot={makeSlot(COLLATERAL_CARD, '1x1', 'full', 1, 1)}
          stale
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(stalePhoneView.container.querySelector('[data-tight="true"]')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Open print kit' })).toBeInTheDocument();
    stalePhoneView.unmount();
  });
});
