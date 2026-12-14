/**
 * Expanded stencil tests for all 6 Events cards:
 * - Renders each card's `expanded` stencil through `ExpandedStencilSurface`
 * - Verifies long-text stress inputs pass `assertZeroBubbleOverflow` and token budgets
 * - Verifies `visibility: 'summary'` redacts event titles, guest names, and org EIN
 * - Verifies governed mutations (`check-in`, `declare-lot`) route through `eventsApi`
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ExpandedStencilSurface,
  STENCIL_TEXT_BUDGETS,
  assertZeroBubbleOverflow,
  type CardModule,
  type ExpandedStencilContext,
} from '@features/widgets';
import type { EventsPageData } from '../data/eventsPageData';
import { EventsPageDataValue } from '../data/EventsPageDataProvider';
import { eventsPageFixture, FIXTURE_NOW, paidSeats, SHOWCASE } from '../data/eventsPageFixture';

const apiMocks = vi.hoisted(() => ({
  updateWhere: vi.fn().mockResolvedValue({ data: [], error: null }),
  createCheckinLink: vi.fn().mockResolvedValue({ data: { token: 'tok' }, error: null }),
  declareAuctionItem: vi.fn().mockResolvedValue({ data: {}, error: null }),
  returnAuctionItemToCatalog: vi.fn().mockResolvedValue({ data: {}, error: null }),
}));

const wsState = vi.hoisted(() => ({
  events: [] as Record<string, unknown>[],
  rsvps: [
    {
      id: 'rsvp-1',
      event_id: 'event-showcase',
      status: 'committed',
      guest_name: 'Elena Martinez-Villarreal',
      guest_email: 'elena@example.org',
      paddle_number: '104',
      table_number: '7',
    },
    {
      id: 'rsvp-2',
      event_id: 'event-showcase',
      status: 'checked_in',
      guest_name: 'Marcus Chen',
      guest_email: 'marcus@example.org',
      paddle_number: '105',
    },
  ] as Record<string, unknown>[],
  tickets: [] as Record<string, unknown>[],
  volunteers: [] as Record<string, unknown>[],
}));

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    eventsApi: { ...actual.eventsApi, ...apiMocks },
  };
});
vi.mock('@contexts/WorkspaceDataContext', () => ({
  useWorkspaceData: () => wsState,
}));
vi.mock('../../useCanManageEvent', () => ({
  useCanManageEvent: () => true,
}));

import {
  CALENDAR_CARD,
  EventsCardDoorsProvider,
  NEXT_EVENT_CARD,
  TICKETING_CARD,
  type EventsCardDoors,
} from './primaryCards';
import { ATTENDANCE_CARD, AUCTION_CARD, COLLATERAL_CARD } from './operationsCards';

const ALL_EVENTS_CARDS: readonly CardModule[] = [
  NEXT_EVENT_CARD,
  CALENDAR_CARD,
  TICKETING_CARD,
  ATTENDANCE_CARD,
  COLLATERAL_CARD,
  AUCTION_CARD,
];

const STRESS_TITLE =
  'Extraordinarily Long Metropolitan Regional Youth Performing Arts Gala and Community Endowment Celebration 2026';

function stressFixture(): EventsPageData {
  const base = eventsPageFixture({
    tickets: paidSeats(SHOWCASE, 'type-general', 18),
  });
  return {
    ...base,
    letterhead: {
      name: 'Greater Northern California Intergenerational Community Arts and Civic Preservation Foundation',
      ein: '95-1234567',
    },
    events: base.events.map((ev, i) =>
      i === 0 ? { ...ev, title: STRESS_TITLE, location: `${STRESS_TITLE} Main Hall` } : ev,
    ),
    auctionItems: (base.auctionItems ?? []).map((lot, i) =>
      i === 0
        ? {
            ...lot,
            title: `${STRESS_TITLE} Private Chef Table`,
            donor: 'Dr. Alexandria Montgomery-Fitzgerald Foundation',
            startingBid: '125000',
          }
        : lot,
    ),
  };
}

function renderExpanded(
  mod: CardModule,
  data: EventsPageData,
  opts: {
    visibility?: 'full' | 'summary';
    doors?: EventsCardDoors;
    collapse?: () => void;
    open?: (key: string) => void;
    onDataMutated?: (keys?: readonly string[]) => void;
  } = {},
) {
  expect(mod.expanded).toBeDefined();
  const context: ExpandedStencilContext = {
    card: mod.card,
    page: 'events',
    visibility: opts.visibility ?? 'full',
    collapse: opts.collapse ?? vi.fn(),
    open: opts.open ?? vi.fn(),
    onDataMutated: opts.onDataMutated,
  };
  return render(
    <EventsPageDataValue value={data}>
      <EventsCardDoorsProvider
        value={{
          now: FIXTURE_NOW,
          onSelectEvent: vi.fn(),
          onCreateEvent: vi.fn(),
          ...opts.doors,
        }}
      >
        <ExpandedStencilSurface
          stencil={mod.expanded!}
          context={context}
          title={mod.card.title}
          icon={mod.icon}
          page="events"
          motion="settled"
        />
      </EventsCardDoorsProvider>
    </EventsPageDataValue>,
  );
}

function mockMatchMedia() {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: false,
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
  mockMatchMedia();
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Events expanded stencils', () => {
  it('declares expanded stencils and drops legacy Popup on all 6 Events cards', () => {
    for (const mod of ALL_EVENTS_CARDS) {
      expect(mod.expanded).toBeDefined();
      expect(mod.Popup).toBeUndefined();
      expect('stencil' in mod).toBe(true);
    }
  });

  it.each(ALL_EVENTS_CARDS.map((mod) => [mod.card.key, mod] as const))(
    'renders %s through ExpandedStencilSurface with zero bubble overflow under stress text',
    (_key, mod) => {
      const data = stressFixture();
      renderExpanded(mod, data);
      const layer = screen.getByTestId('expanded-stencil-layer');
      assertZeroBubbleOverflow(layer);
      for (const chip of layer.querySelectorAll('button[aria-pressed] span')) {
        expect((chip.textContent ?? '').length).toBeLessThanOrEqual(STENCIL_TEXT_BUDGETS.chip);
      }
      expect(layer.querySelectorAll('[data-stencil-bubble]').length).toBeGreaterThan(0);
    },
  );

  it.each(ALL_EVENTS_CARDS.map((mod) => [mod.card.key, mod] as const))(
    'redacts event titles, guest names, and EIN at summary visibility for %s',
    (_key, mod) => {
      const data = eventsPageFixture({
        tickets: paidSeats(SHOWCASE, 'type-general', 5),
      });
      renderExpanded(mod, data, { visibility: 'summary' });
      const layer = screen.getByTestId('expanded-stencil-layer');
      assertZeroBubbleOverflow(layer);
      expect(screen.queryByText(/Spring Apprentice Showcase/)).toBeNull();
      expect(screen.queryByText(/Elena Martinez-Villarreal/)).toBeNull();
      expect(screen.queryByText(/95-0000000/)).toBeNull();
    },
  );

  it('persists guest check-in through eventsApi in attendance action-queue', async () => {
    const data = eventsPageFixture();
    const onDataMutated = vi.fn();
    renderExpanded(ATTENDANCE_CARD, data, { onDataMutated });
    const checkInBtn = screen.getByRole('button', { name: 'Check in' });
    await act(async () => {
      fireEvent.click(checkInBtn);
    });
    expect(apiMocks.updateWhere).toHaveBeenCalledWith(
      'event_rsvps',
      { id: 'rsvp-1' },
      expect.objectContaining({ status: 'checked_in' }),
    );
    expect(onDataMutated).toHaveBeenCalledWith(['attendance', 'next']);
  });

  it('requires confirmation before declaring an auction lot in auction kanban-board', async () => {
    const data = eventsPageFixture();
    const onDataMutated = vi.fn();
    renderExpanded(AUCTION_CARD, data, { onDataMutated });
    const listBtns = screen.getAllByRole('button', { name: 'List lot' });
    fireEvent.click(listBtns[0]);
    expect(apiMocks.declareAuctionItem).not.toHaveBeenCalled();
    const confirmBtns = screen.getAllByRole('button', { name: 'List lot' });
    await act(async () => {
      fireEvent.click(confirmBtns[confirmBtns.length - 1]);
    });
    expect(apiMocks.declareAuctionItem).toHaveBeenCalledTimes(1);
    expect(onDataMutated).toHaveBeenCalledWith(['auction']);
  });
});
