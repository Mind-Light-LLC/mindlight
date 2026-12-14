import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CardFace,
  CardFrame,
  ExpandedStencilSurface,
  cardSize,
  type CardModule,
  type CardSizeClass,
  type CardSlot,
  type ExpandedStencilContext,
} from '@features/widgets';
import { readOf, type EventsPageData } from '../data/eventsPageData';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW, paidSeats, SHOWCASE } from '../data/eventsPageFixture';

const wsSlices = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
  rsvps: [] as Record<string, unknown>[],
  tickets: [] as Record<string, unknown>[],
  volunteers: [] as Record<string, unknown>[],
}));

vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => wsSlices,
}));

import {
  CALENDAR_CARD,
  EventsCardDoorsProvider,
  faceCardState,
  newEventAction,
  NEXT_EVENT_CARD,
  TICKETING_CARD,
  type EventsCardDoors,
} from './primaryCards';

function makeSlot(
  mod: CardModule,
  sizeClass: CardSizeClass = 'large',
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

describe('primaryCards', () => {
  it('defines primary stencil cards on events with resizable presets and summary support', () => {
    for (const mod of [NEXT_EVENT_CARD, CALENDAR_CARD, TICKETING_CARD]) {
      expect(mod.card.page).toBe('events');
      expect(mod.card.group).toBe('programs');
      expect(mod.card.fixed).toBe(false);
      expect(mod.card.hasSummaryFace).toBe(true);
      expect(mod.card.defaultSize).toEqual(cardSize(2, 2));
      expect(mod.card.minSize).toEqual(cardSize(1, 1));
      expect(mod.card.maxSize).toEqual(cardSize(4, 2));
      expect(mod.card.presets).toEqual([cardSize(1, 1), cardSize(2, 1), cardSize(2, 2)]);
      expect('stencil' in mod).toBe(true);
    }
  });

  it('maps face states to CardState and wires New event action only when present', () => {
    const retry = vi.fn();
    expect(faceCardState({ state: 'loading' }, retry)).toEqual({ status: 'loading' });
    expect(faceCardState({ state: 'failed', reason: 'down' }, retry)).toEqual({
      status: 'error',
      retry,
    });
    const onCreate = vi.fn();
    expect(newEventAction()).toMatchObject({ label: 'New event' });
    expect(
      faceCardState(
        { state: 'empty', sentence: 'Nothing scheduled.' },
        retry,
        newEventAction(onCreate),
      ),
    ).toEqual({
      status: 'empty',
      title: 'Nothing on the calendar',
      message: 'Nothing scheduled.',
      action: { label: 'New event', onClick: onCreate },
    });
  });

  it('renders NEXT_EVENT_CARD via CardFace and expanded creator-studio doors', () => {
    const data = eventsPageFixture();
    const onSelectEvent = vi.fn();
    const onCreateEvent = vi.fn();
    const collapse = vi.fn();
    const open = vi.fn();
    const StateProbe = () => {
      const st = NEXT_EVENT_CARD.useCardState();
      return <div data-testid="state">{st.status}</div>;
    };
    const ctx: ExpandedStencilContext = {
      card: NEXT_EVENT_CARD.card,
      page: 'events',
      visibility: 'full',
      collapse,
      open,
    };

    render(
      <Harness data={data} doors={{ onSelectEvent, onCreateEvent }}>
        <StateProbe />
        <CardFace module={NEXT_EVENT_CARD} slot={makeSlot(NEXT_EVENT_CARD)} open={open} />
        <ExpandedStencilSurface
          stencil={NEXT_EVENT_CARD.expanded!}
          context={ctx}
          title={NEXT_EVENT_CARD.card.title}
          icon={NEXT_EVENT_CARD.icon}
          page="events"
          motion="settled"
        />
      </Harness>,
    );

    expect(screen.getByTestId('state')).toHaveTextContent('ready');
    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('days away')).toBeInTheDocument();
    expect(
      screen.getAllByText(/Spring Apprentice Showcase and Benefit/).length,
    ).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: 'Manage event' }));
    expect(collapse).toHaveBeenCalledTimes(1);
    expect(onSelectEvent).toHaveBeenCalledWith(SHOWCASE);
    fireEvent.click(screen.getByRole('button', { name: 'Create event' }));
    expect(onCreateEvent).toHaveBeenCalledTimes(1);
    fireEvent.click(screen.getByRole('button', { name: 'View calendar' }));
    expect(open).toHaveBeenCalledWith('calendar');
  });

  it('renders CALENDAR_CARD and TICKETING_CARD via CardFace and expanded surfaces', () => {
    const data = eventsPageFixture({
      tickets: paidSeats(SHOWCASE, 'type-general', 5),
    });
    const collapse = vi.fn();
    const open = vi.fn();
    const calCtx: ExpandedStencilContext = {
      card: CALENDAR_CARD.card,
      page: 'events',
      visibility: 'full',
      initialFilter: { period: '2026-12-01' },
      collapse,
      open,
    };
    const ticketCtx: ExpandedStencilContext = {
      card: TICKETING_CARD.card,
      page: 'events',
      visibility: 'full',
      collapse,
      open,
    };

    const nowThisWeek = new Date(2026, 10, 30, 9, 0);
    const { rerender } = render(
      <Harness data={data} doors={{ now: nowThisWeek }}>
        <CardFace module={CALENDAR_CARD} slot={makeSlot(CALENDAR_CARD)} open={open} />
        <ExpandedStencilSurface
          stencil={CALENDAR_CARD.expanded!}
          context={calCtx}
          title={CALENDAR_CARD.card.title}
          icon={CALENDAR_CARD.icon}
          page="events"
          motion="settled"
        />
        <CardFace module={TICKETING_CARD} slot={makeSlot(TICKETING_CARD)} open={open} />
        <ExpandedStencilSurface
          stencil={TICKETING_CARD.expanded!}
          context={ticketCtx}
          title={TICKETING_CARD.card.title}
          icon={TICKETING_CARD.icon}
          page="events"
          motion="settled"
        />
      </Harness>,
    );

    expect(screen.getByText('of 160 sold')).toBeInTheDocument();
    expect(screen.getAllByText('5').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('expanded-calendar-matrix')).toBeInTheDocument();
    expect(screen.getByTestId('expanded-graph-explorer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /^Tue\s*1/i }));
    expect(open).toHaveBeenCalledWith({ period: '2026-12-01' });

    fireEvent.click(screen.getByRole('button', { name: /Weingart Foundation due/ }));
    expect(open).toHaveBeenCalledWith({
      item: 'grant-app-app-weingart',
      period: '2026-12-12',
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next event' }));
    expect(open).toHaveBeenCalledWith('next');

    const empty = eventsPageFixture({
      reads: {
        workspace: readOf(true, null),
        ticketTypes: readOf(false, null),
        auction: readOf(false, null),
        grantDates: readOf(false, null),
        financeDates: readOf(false, null),
      },
    });
    rerender(
      <Harness data={empty}>
        <CardFace module={CALENDAR_CARD} slot={makeSlot(CALENDAR_CARD)} open={open} />
      </Harness>,
    );
    expect(
      renderHook(() => CALENDAR_CARD.useCardState(), {
        wrapper: ({ children }) => <Harness data={empty}>{children}</Harness>,
      }).result.current,
    ).toEqual({ status: 'loading' });
  });

  it.each([
    ['1x1', 1, 1],
    ['wide', 2, 1],
    ['wide', 4, 1],
    ['tall', 1, 2],
    ['large', 2, 2],
  ] as const)('renders primary cards cleanly at %s (%sx%s) span', (sizeClass, cols, rows) => {
    const data = eventsPageFixture({
      tickets: paidSeats(SHOWCASE, 'type-general', 5),
    });
    render(
      <Harness data={data}>
        <CardFace
          module={NEXT_EVENT_CARD}
          slot={makeSlot(NEXT_EVENT_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
        <CardFace
          module={CALENDAR_CARD}
          slot={makeSlot(CALENDAR_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
        <CardFace
          module={TICKETING_CARD}
          slot={makeSlot(TICKETING_CARD, sizeClass, 'full', cols, rows)}
          open={vi.fn()}
        />
      </Harness>,
    );

    expect(screen.getByText('15')).toBeInTheDocument();
    expect(screen.getByText('5')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'This week' })).toBeInTheDocument();
  });

  it('handles stale tight layout, phone layout, summary privacy, and non-ready CardFrame states', () => {
    const data = eventsPageFixture({
      tickets: paidSeats(SHOWCASE, 'type-general', 5),
    });
    const staleView = render(
      <Harness data={data}>
        <CardFace
          module={NEXT_EVENT_CARD}
          slot={makeSlot(NEXT_EVENT_CARD, '1x1', 'full', 1, 1)}
          stale
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(staleView.container.querySelector('[data-tight="true"]')).toBeInTheDocument();
    staleView.unmount();

    mockMatchMedia(true);
    const phoneView = render(
      <Harness data={data} doors={{ now: new Date(2026, 10, 30, 9, 0) }}>
        <CardFace
          module={CALENDAR_CARD}
          slot={makeSlot(CALENDAR_CARD, '1x1', 'full', 1, 1)}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.queryByRole('list')).toBeNull();
    expect(screen.queryByRole('button', { name: /^Tue\s*1/i })).toBeNull();
    phoneView.unmount();
    mockMatchMedia(false);

    const summaryView = render(
      <Harness data={data}>
        <CardFace
          module={NEXT_EVENT_CARD}
          slot={makeSlot(NEXT_EVENT_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={CALENDAR_CARD}
          slot={makeSlot(CALENDAR_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
        <CardFace
          module={TICKETING_CARD}
          slot={makeSlot(TICKETING_CARD, 'large', 'summary')}
          open={vi.fn()}
        />
      </Harness>,
    );
    expect(screen.getAllByText(/Totals only\./).length).toBe(3);
    expect(screen.queryByText(/Spring Apprentice Showcase/)).toBeNull();
    expect(screen.queryByText(/Weingart Foundation/)).toBeNull();
    expect(screen.queryByText(/Patron table/)).toBeNull();
    summaryView.unmount();

    const connectSpy = vi.fn();
    const frameView = render(
      <Harness data={data}>
        <CardFrame
          icon={TICKETING_CARD.icon}
          slot={makeSlot(TICKETING_CARD)}
          state={{
            status: 'not-connected',
            source: 'Stripe Ticketing',
            action: { label: 'Connect Stripe Ticketing', onClick: connectSpy },
          }}
        />
      </Harness>,
    );
    expect(screen.getByText('Not connected')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Connect Stripe Ticketing/i })).toBeNull();
    frameView.unmount();
  });
});
