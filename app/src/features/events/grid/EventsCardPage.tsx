/**
 * Events as one page of workspace cards behind `events.card_grid`, mounted with the Events
 * vermilion accent (`page: 'events'`), saved on-device card arrangement, live Arrange mode,
 * and URL deep-link sync (`?tab=`, `?card=`).
 */
import * as React from 'react';
import { useSearchParams } from 'react-router';
import { Plus } from 'lucide-react';
import { SurfaceState } from '@components/ui/SurfaceState';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { workspaceAccentVars } from '@features/phil';
import * as W from '@features/widgets';
import { useMlScene } from '@hooks/useMlScene';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import { getTeamRoleTier } from '@lib/teamRoleTiers';
import { goingCount } from './data/eventsPageData';
import { EventsPageDataProvider, useEventsPageData } from './data/EventsPageDataProvider';
import { plural } from './cards/faceModel';
import { nextFace } from './cards/nextFace';
import {
  CALENDAR_CARD,
  EventsCardDoorsProvider,
  NEXT_EVENT_CARD,
  TICKETING_CARD,
  type EventsCardDoors,
} from './cards/primaryCards';
import { ATTENDANCE_CARD, AUCTION_CARD, COLLATERAL_CARD } from './cards/operationsCards';
import { cardForTabId } from './deepLinks';

export const EVENTS_CARD_MODULES: readonly W.CardModule[] = [
  NEXT_EVENT_CARD,
  CALENDAR_CARD,
  TICKETING_CARD,
  AUCTION_CARD,
  ATTENDANCE_CARD,
  COLLATERAL_CARD,
];

export const EVENTS_SEEDS: readonly W.LayoutSeed[] = EVENTS_CARD_MODULES.map((m) => m.card.key);
export const eventsCardRegistry = (): W.CardRegistry =>
  W.cardRegistry('events', EVENTS_CARD_MODULES);

export function askPhilAboutEventsCard(module: W.CardModule): void {
  const prompt = `What is coming up or missing on record for ${module.card.title} in Events?`;
  window.dispatchEvent(new CustomEvent('open-phil', { detail: { prompt } }));
}

export interface EventsCardPageProps {
  nonprofitId: string;
  routeTabId?: string | null;
  onSelectEvent?: (eventId: string) => void;
  onCreateEvent?: () => void;
  auctionFocusEventId?: string | null;
  headerExtras?: React.ReactNode;
  store?: W.CardLayoutStore;
  now?: Date;
}

function EventsBrief({ now }: { now?: Date }) {
  const data = useEventsPageData();
  if (data.reads.workspace.state === 'loading') {
    return <span data-testid="events-brief">Loading your events and guest counts.</span>;
  }
  if (data.reads.workspace.state === 'failed') {
    return (
      <span role="alert" data-testid="events-brief">
        Your events could not load right now.
      </span>
    );
  }
  const next = nextFace(data, '1x1', now);
  if (next.state === 'ready') {
    const when =
      next.daysUntil <= 0
        ? 'today'
        : `in ${next.daysUntil} ${plural(next.daysUntil, 'day', 'days')}`;
    const going = data.rsvps ? goingCount(next.eventId, data.rsvps) : null;
    const guests =
      going === null
        ? 'guest counts unavailable'
        : `${going}${next.seats ? ` of ${next.seats}` : ''} signed up`;
    return (
      <span data-testid="events-brief">
        <b>{next.title}</b> is {when}, with <b>{guests}</b>.
      </span>
    );
  }
  if (data.events.length > 0) {
    return (
      <span data-testid="events-brief">
        <b>{`${data.events.length} past ${plural(data.events.length, 'event', 'events')}`}</b> on
        record, with none scheduled next.
      </span>
    );
  }
  return (
    <span data-testid="events-brief">
      No upcoming events scheduled yet. Add an event to track invites, tickets, auctions, and door
      check-in.
    </span>
  );
}

function useEventsOpenCard(routeTabId?: string | null, auctionFocusEventId?: string | null) {
  const [params, setParams] = useSearchParams();
  const tabParam = params.get(DASHBOARD_TAB_PARAM);
  const linked = cardForTabId(tabParam) ?? cardForTabId(routeTabId);
  const cardFromUrl = W.readCardParam(params.toString());
  const [openCard, setOpenCardState] = React.useState<string | null>(
    () => cardFromUrl ?? linked ?? null,
  );
  const lastLinkRef = React.useRef(`${tabParam ?? ''}|${routeTabId ?? ''}`);

  React.useEffect(() => {
    const sig = `${tabParam ?? ''}|${routeTabId ?? ''}`;
    if (cardFromUrl) {
      setOpenCardState(cardFromUrl);
      lastLinkRef.current = sig;
      return;
    }
    if (sig !== lastLinkRef.current) {
      lastLinkRef.current = sig;
      setOpenCardState(linked);
    }
  }, [cardFromUrl, linked, routeTabId, tabParam]);

  React.useEffect(() => {
    if (auctionFocusEventId) setOpenCardState('auction');
  }, [auctionFocusEventId]);

  const setOpenCard = React.useCallback(
    (key: string | null) => {
      setOpenCardState(key);
      setParams(
        (prev) => {
          const next = new URLSearchParams(W.writeCardParam(prev.toString(), key));
          if (next.get(DASHBOARD_TAB_PARAM)?.includes(':')) next.set(DASHBOARD_TAB_PARAM, 'events');
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );
  return { openCard, setOpenCard };
}

export default function EventsCardPage(p: EventsCardPageProps) {
  const { onSelectEvent, onCreateEvent, auctionFocusEventId, now } = p;
  const ws = useWorkspace() as {
    userRole?: unknown;
    isPlatformAdmin?: boolean;
    isDemoMode?: boolean;
    expandedStencilV8Enabled?: boolean;
  };
  const role = typeof ws.userRole === 'string' ? ws.userRole : null;
  const tier = ws.isPlatformAdmin === true || ws.isDemoMode === true ? 0 : getTeamRoleTier(role);
  const viewer = React.useMemo<W.CardViewer>(() => ({ tier, role }), [tier, role]);
  const registry = React.useMemo(() => eventsCardRegistry(), []);
  const savedStore = React.useMemo(() => p.store ?? W.createSavedCardLayoutStore(), [p.store]);
  const { openCard, setOpenCard } = useEventsOpenCard(p.routeTabId, auctionFocusEventId);
  const scene = useMlScene();
  const doors = React.useMemo<EventsCardDoors>(
    () => ({
      onSelectEvent,
      onCreateEvent,
      onOpenCard: setOpenCard,
      auctionFocusEventId,
      now,
    }),
    [onSelectEvent, onCreateEvent, setOpenCard, auctionFocusEventId, now],
  );
  const topLeftAction = onCreateEvent ? (
    <button
      type="button"
      className={`${W.v8Faces.v8Btn} ${W.v8Faces.v8BtnPri}`}
      data-testid="events-new-btn"
      onClick={onCreateEvent}
    >
      <Plus size={15} aria-hidden="true" /> New event
    </button>
  ) : null;
  const headerTools = p.headerExtras ?? null;

  const fallback = (
    <SurfaceState state="loading" shape="rows" lines={3} label="Loading Events cards" />
  );
  const vars = workspaceAccentVars('events', scene) as unknown as React.CSSProperties;
  const pageProps: W.WorkspaceCardPageProps = {
    registry,
    defaults: EVENTS_SEEDS,
    store: savedStore,
    orgKey: p.nonprofitId,
    viewer,
    label: 'Events cards',
    openCard,
    onOpenCardChange: setOpenCard,
    onAskPhil: askPhilAboutEventsCard,
    title: 'Events',
    subtitle: 'Invites, ticketing, auctions, and attendance.',
    topLeftAction,
    freshnessLabel: 'Events synced',
    headerTools,
    brief: <EventsBrief now={now} />,
    expandedStencil: ws.expandedStencilV8Enabled,
  };

  return (
    <div data-testid="events-card-page" style={vars}>
      <EventsPageDataProvider nonprofitId={p.nonprofitId} now={now}>
        <EventsCardDoorsProvider value={doors}>
          <React.Suspense fallback={fallback}>
            <W.WorkspaceCardPage {...pageProps} />
          </React.Suspense>
        </EventsCardDoorsProvider>
      </EventsPageDataProvider>
    </div>
  );
}
