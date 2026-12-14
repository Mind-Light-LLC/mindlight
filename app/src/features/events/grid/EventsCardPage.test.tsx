import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { Suspense } from 'react';
import { MemoryRouter, useSearchParams } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetOverlayRuntime } from '@components/ui/modal/overlayRuntime';
import { createLocalCardLayoutStore, type CardLayoutStore } from '@features/widgets';
import { FIXTURE_NOW, SHOWCASE } from './data/eventsPageFixture';

const api = vi.hoisted(() => ({
  eventsApi: { listAuctionItems: vi.fn(), listTicketTypes: vi.fn() },
  grantsApi: { listApplicationsEnriched: vi.fn() },
  grantMilestonesApi: { listForNonprofit: vi.fn() },
  fiscalPeriodsApi: { list: vi.fn() },
  financialsApi: { listRecurringExpenses: vi.fn(), listInvoices: vi.fn() },
}));
const wsData = vi.hoisted(() => ({
  nonprofit: { id: 'org-1', name: 'Harbor Civic Arts', ein: '95-0000000' },
  events: [] as Record<string, unknown>[],
  rsvps: [] as Record<string, unknown>[],
  tickets: [] as Record<string, unknown>[],
  volunteers: [] as Record<string, unknown>[],
  refresh: vi.fn(),
}));
const viewerCtx = {
  userRole: 'admin',
  isPlatformAdmin: false,
  isDemoMode: false,
  expandedStencilV8Enabled: true,
};

vi.mock('@api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@api')>();
  return {
    ...actual,
    eventsApi: { ...actual.eventsApi, ...api.eventsApi },
    grantsApi: { ...actual.grantsApi, ...api.grantsApi },
    grantMilestonesApi: { ...actual.grantMilestonesApi, ...api.grantMilestonesApi },
    fiscalPeriodsApi: { ...actual.fiscalPeriodsApi, ...api.fiscalPeriodsApi },
    financialsApi: { ...actual.financialsApi, ...api.financialsApi },
  };
});
vi.mock('@contexts/WorkspaceDataContext', () => ({ useWorkspaceData: () => wsData }));
vi.mock('@contexts/WorkspaceContext', () => ({ useWorkspace: () => viewerCtx }));
vi.mock('@hooks/useMlScene', () => ({ useMlScene: () => 'morning' }));
vi.mock('@features/phil', () => ({ workspaceAccentVars: () => ({}) }));
vi.mock('../useCanManageEvent', () => ({ useCanManageEvent: () => true }));

import EventsCardPage, { EVENTS_CARD_MODULES, eventsCardRegistry } from './EventsCardPage';

let store: CardLayoutStore;

function UrlProbe() {
  const [params] = useSearchParams();
  return <div data-testid="url-search">{params.toString()}</div>;
}

function renderEventsCards(opts: { url?: string; routeTabId?: string | null } = {}) {
  const [onSelectEvent, onCreateEvent] = [vi.fn(), vi.fn()];
  const view = render(
    <MemoryRouter initialEntries={[opts.url ?? '/']}>
      <UrlProbe />
      <Suspense fallback={<p>Loading</p>}>
        <EventsCardPage
          nonprofitId="org-1"
          routeTabId={opts.routeTabId ?? null}
          onSelectEvent={onSelectEvent}
          onCreateEvent={onCreateEvent}
          store={store}
          now={FIXTURE_NOW}
        />
      </Suspense>
    </MemoryRouter>,
  );
  return { ...view, onSelectEvent, onCreateEvent };
}

const ok = { data: [], error: null };
const SHOWCASE_ROW = {
  id: SHOWCASE,
  title: 'Spring Apprentice Showcase and Benefit',
  event_date: '2026-12-01T18:00:00',
  venue: 'Warner Grand Annex Theater',
  max_capacity: 160,
  ticket_price: 150,
  event_type: 'paid',
};

describe('EventsCardPage', () => {
  beforeEach(() => {
    wsData.events = [SHOWCASE_ROW];
    wsData.rsvps = [{ id: 'r1', event_id: SHOWCASE, status: 'committed' }];
    wsData.tickets = [{ id: 't1', event_id: SHOWCASE, payment_status: 'completed', quantity: 2 }];
    wsData.refresh.mockReset();
    const lot = {
      id: 'lot-1',
      title: 'Dinner for four',
      status: 'Active',
      event_id: SHOWCASE,
      starting_bid: 150,
      value: 400,
    };
    const tier = { id: 'tt-1', name: 'General', price: 150, quantity_total: 120, is_active: true };
    const app = {
      id: 'app-1',
      status: 'in_progress',
      grant_opportunity: { funder_name: 'Weingart', deadline: '2026-12-12' },
    };
    api.eventsApi.listAuctionItems.mockReset().mockResolvedValue({ data: [lot], error: null });
    api.eventsApi.listTicketTypes.mockReset().mockResolvedValue({ data: [tier], error: null });
    api.grantsApi.listApplicationsEnriched.mockResolvedValue({ data: [app], error: null });
    api.grantMilestonesApi.listForNonprofit.mockResolvedValue(ok);
    api.fiscalPeriodsApi.list.mockResolvedValue(ok);
    api.financialsApi.listRecurringExpenses.mockResolvedValue(ok);
    api.financialsApi.listInvoices.mockResolvedValue(ok);
    window.localStorage.clear();
    store = createLocalCardLayoutStore();
    vi.spyOn(Element.prototype, 'clientWidth', 'get').mockImplementation(() => 1000);
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal('PointerEvent', MouseEvent);
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe() {}
        disconnect() {}
      },
    );
  });

  afterEach(() => {
    resetOverlayRuntime();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('renders all six Events cards under data-page="events" with Events synced, New event, and live Arrange', async () => {
    expect(eventsCardRegistry().page).toBe('events');
    const { container, onCreateEvent } = renderEventsCards();
    expect(await screen.findByRole('heading', { name: 'Events' })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByTestId('events-brief')).toHaveTextContent(
        'Spring Apprentice Showcase and Benefit is in 15 days, with 1 of 160 signed up.',
      ),
    );
    expect(screen.getByText('Events synced')).toBeInTheDocument();
    const pageRoot = container.querySelector('[data-testid="events-card-page"] > [data-page]');
    expect(pageRoot).toHaveAttribute('data-page', 'events');

    const articles = screen.getAllByRole('article');
    expect(articles.map((a) => a.querySelector('h2')?.textContent)).toEqual(
      EVENTS_CARD_MODULES.map((m) => m.card.title),
    );
    for (const article of articles) {
      expect(article).toHaveAttribute('data-page', 'events');
    }

    expect(await screen.findByText('Listed')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();
    expect(screen.getByText('Sold')).toBeInTheDocument();
    expect(screen.getByText(/Volunteer shifts are not recorded yet\./)).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('events-new-btn'));
    expect(onCreateEvent).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Open print kit' }));
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(await layer.findByTestId('expanded-media-gallery')).toBeInTheDocument();
    fireEvent.click(layer.getByRole('button', { name: /Collapse Print and Collateral/i }));
    await waitFor(() => expect(screen.queryByTestId('expanded-stencil-layer')).toBeNull());

    const arrangeBtn = screen.getByTestId('grid-arrange');
    expect(arrangeBtn).toHaveTextContent('Arrange');
    expect(arrangeBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(arrangeBtn);
    expect(arrangeBtn).toHaveTextContent('Done');
    expect(arrangeBtn).toHaveAttribute('aria-pressed', 'true');
    const tray = await screen.findByTestId('grid-tray');
    expect(tray).toHaveAttribute('data-page', 'events');

    fireEvent.click(screen.getByRole('button', { name: 'Remove Next event from this page' }));
    expect(await within(tray).findByTestId('grid-tray-next')).toBeInTheDocument();
    fireEvent.click(within(tray).getByTestId('grid-tray-next'));
    await waitFor(() => expect(within(tray).queryByTestId('grid-tray-next')).toBeNull());

    fireEvent.click(arrangeBtn);
    expect(arrangeBtn).toHaveTextContent('Arrange');
    expect(arrangeBtn).toHaveAttribute('aria-pressed', 'false');
  });

  it.each([
    ['/?tab=events:overview', null, 'expanded-creator-studio'],
    ['/?tab=events:calendar', null, 'expanded-calendar-matrix'],
    ['/?tab=events:ticketing', null, 'expanded-graph-explorer'],
    ['/?tab=events:auction', null, 'expanded-kanban-board'],
    ['/?tab=events:attendance', null, 'expanded-action-queue'],
    ['/', 'events:collateral', 'expanded-media-gallery'],
  ])('deep-links %s (route %s) to %s', async (url, routeTabId, testId) => {
    renderEventsCards({ url, routeTabId });
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(await layer.findByTestId(testId)).toBeInTheDocument();
  });

  it('switches from Next event expanded surface to Calendar and wires event selection', async () => {
    const { onSelectEvent } = renderEventsCards({ url: '/?tab=events:overview' });
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    expect(await layer.findByTestId('expanded-creator-studio')).toBeInTheDocument();
    fireEvent.click(layer.getByRole('button', { name: 'Manage event' }));
    expect(onSelectEvent).toHaveBeenCalledWith(SHOWCASE);
  });

  it('switches from Next event expanded surface to Calendar and updates URL', async () => {
    renderEventsCards({ url: '/?tab=events:overview' });
    const layer = within(await screen.findByTestId('expanded-stencil-layer'));
    fireEvent.click(await layer.findByRole('button', { name: 'View calendar' }));
    expect(await screen.findByTestId('expanded-calendar-matrix')).toBeInTheDocument();
    expect(screen.getByTestId('url-search')).toHaveTextContent('tab=events&card=calendar');
  });

  it('renders an honest error with retry when auction fails, and never renders missing RSVPs as zero', async () => {
    api.eventsApi.listAuctionItems.mockResolvedValue({ data: null, error: { message: 'denied' } });
    (wsData as { rsvps: unknown }).rsvps = null;
    renderEventsCards();
    expect(await screen.findByText('Auction could not load. Nothing was changed.')).toBeVisible();
    expect(screen.getAllByText(/RSVPs are not available\./).length).toBeGreaterThanOrEqual(1);
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(wsData.refresh).toHaveBeenCalledWith({ background: true });
    await waitFor(() => expect(api.eventsApi.listAuctionItems).toHaveBeenCalledTimes(2));
  });
});
