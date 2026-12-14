/**
 * Operations Events card modules (`auction`, `attendance`, `collateral`).
 */
import { Gavel, Printer, UserCheck } from 'lucide-react';
import * as W from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { useAttendanceExpandedModel } from './attendanceExpanded';
import { attendanceFace, attendanceFigureModel } from './attendanceFace';
import { useAuctionExpandedModel } from './auctionExpanded';
import { auctionFace, auctionPipelineModel } from './auctionFace';
import { useCollateralExpandedModel } from './collateralExpanded';
import { collateralFace, collateralSetupModel } from './collateralFace';
import {
  eventsCard,
  faceCardState,
  fullPopup,
  newEventAction,
  useEventsCardDoors,
} from './primaryCards';

const wide = W.cardSize(2, 1);
const large = W.cardSize(2, 2);

function useAuctionPipeline(view: W.StencilView): W.PipelineModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  return auctionPipelineModel(auctionFace(data, view.sizeClass, doors.now), data, view);
}

export const AUCTION_CARD: W.CardModule = {
  card: eventsCard('auction', 'Auction', large),
  icon: Gavel,
  popup: fullPopup(
    'Donated lots in the catalog, event-night carts, and the spotter console.',
    'From your auction catalog.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      auctionFace(data, 'large', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'pipeline', useModel: useAuctionPipeline },
  expanded: { kind: 'kanban-board', shape: 'wide', useModel: useAuctionExpandedModel },
};

function useAttendanceFigure(view: W.StencilView): W.FigureModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  return attendanceFigureModel(attendanceFace(data, view.sizeClass, doors.now), view);
}

export const ATTENDANCE_CARD: W.CardModule = {
  card: eventsCard('attendance', 'Attendance', wide),
  icon: UserCheck,
  popup: fullPopup(
    'Door check-in, paddle numbers, and the live stage screen.',
    'From your event RSVPs.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      attendanceFace(data, 'wide', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'figure', useModel: useAttendanceFigure },
  expanded: { kind: 'action-queue', shape: 'ledger', useModel: useAttendanceExpandedModel },
};

function useCollateralSetup(view: W.StencilView): W.SetupModel {
  const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
  const run = () => {
    if (doors.onOpenCard) {
      doors.onOpenCard('collateral');
    } else {
      dispatchDashboardTabNavigation('events:collateral', 'Open print kit');
    }
  };
  return collateralSetupModel(collateralFace(data, view.sizeClass, doors.now), data, view, run);
}

export const COLLATERAL_CARD: W.CardModule = {
  card: eventsCard('collateral', 'Print and Collateral', wide),
  icon: Printer,
  popup: fullPopup(
    'Programs, name badges, table tents, and auction paddles on your letterhead.',
    'From Events and Organization settings.',
  ),
  useCardState: () => {
    const [data, doors] = [useEventsPageData(), useEventsCardDoors()];
    return faceCardState(
      collateralFace(data, 'wide', doors.now),
      data.retry,
      newEventAction(doors.onCreateEvent),
    );
  },
  stencil: { kind: 'setup', useModel: useCollateralSetup },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useCollateralExpandedModel },
};
