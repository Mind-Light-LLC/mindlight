/**
 * Primary Events card modules (`next`, `calendar`, `ticketing`) and shared card doors.
 */
import { createContext, useContext } from 'react';
import { CalendarClock, CalendarDays, Ticket } from 'lucide-react';
import * as W from '@features/widgets';
import { emptyCardState, tabDoor } from '@features/widgets';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { useCalendarExpandedModel } from './calendarExpanded';
import { calendarFace, calendarStencilModel } from './calendarFace';
import type { FaceModel } from './faceModel';
import { useNextExpandedModel } from './nextExpanded';
import { nextFace, nextFigureModel } from './nextFace';
import { useTicketingExpandedModel } from './ticketingExpanded';
import { ticketingFace, ticketingFigureModel } from './ticketingFace';

export interface EventsCardDoors {
  onSelectEvent?: (eventId: string) => void;
  onCreateEvent?: () => void;
  onOpenCard?: (key: string) => void;
  auctionFocusEventId?: string | null;
  now?: Date;
}

const EventsCardDoorsContext = createContext<EventsCardDoors>({});
export const EventsCardDoorsProvider = EventsCardDoorsContext.Provider;
export const useEventsCardDoors = () => useContext(EventsCardDoorsContext);

const small = W.cardSize(1, 1);
const wide = W.cardSize(2, 1);
const large = W.cardSize(2, 2);
const widest = W.cardSize(4, 2);
const EVENTS_PRESETS = [small, wide, large] as const;

export const eventsCard = (key: string, title: string, span = large) =>
  W.defineCard({
    key,
    title,
    page: 'events',
    group: 'programs',
    hasSummaryFace: true,
    size: { min: small, max: widest, presets: EVENTS_PRESETS, defaultSize: span },
  });
export const fullPopup = (sentence: string, source: string): W.CardPopupSpec => ({
  size: 'full',
  sentence,
  source,
});
export const newEventAction = (onCreate?: () => void) =>
  onCreate ? { label: 'New event', onClick: onCreate } : tabDoor('events', 'New event');

export function faceCardState<Ready>(
  face: FaceModel<Ready>,
  retry: () => void,
  action?: { label: string; onClick: () => void },
): W.CardState {
  if (face.state === 'loading') return { status: 'loading' };
  if (face.state === 'failed') return { status: 'error', retry };
  if (face.state === 'empty') {
    return emptyCardState({
      title: 'Nothing on the calendar',
      message: face.sentence,
      action: action ?? tabDoor('events', 'New event'),
    });
  }
  return { status: 'ready' };
}

function useNextFigure(view: W.StencilView): W.FigureModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  const faceSize = view.sizeClass === '1x1' ? '1x1' : 'large';
  return nextFigureModel(nextFace(data, faceSize, doors.now), view);
}

export const NEXT_EVENT_CARD: W.CardModule = {
  card: eventsCard('next', 'Next event'),
  icon: CalendarClock,
  popup: fullPopup(
    'Every upcoming gathering, its guest counts, and recent past events.',
    'From your Events record.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      nextFace(data, 'large', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'figure', useModel: useNextFigure },
  expanded: { kind: 'creator-studio', shape: 'wide', useModel: useNextExpandedModel },
};

function useCalendarStencil(view: W.StencilView): W.CalendarModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  return calendarStencilModel(calendarFace(data, view.sizeClass, doors.now), data, view, doors.now);
}

export const CALENDAR_CARD: W.CardModule = {
  card: eventsCard('calendar', 'Calendar'),
  icon: CalendarDays,
  popup: fullPopup(
    'Events, grant deadlines, and finance obligations on one organization calendar.',
    'From Events, Grants, and Finances.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      calendarFace(data, 'large', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'calendar', useModel: useCalendarStencil },
  expanded: { kind: 'calendar-matrix', shape: 'wide', useModel: useCalendarExpandedModel },
};

function useTicketingFigure(view: W.StencilView): W.FigureModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  return ticketingFigureModel(ticketingFace(data, view.sizeClass, doors.now), view);
}

export const TICKETING_CARD: W.CardModule = {
  card: eventsCard('ticketing', 'Ticketing'),
  icon: Ticket,
  popup: fullPopup(
    'Ticket sales, comped seats, and the public event page.',
    'From your Events and ticket orders.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      ticketingFace(data, 'large', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'figure', useModel: useTicketingFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: useTicketingExpandedModel },
};
