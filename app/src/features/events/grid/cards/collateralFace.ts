/** Print and Collateral (`collateral`): print pieces and letterhead readiness. Pure. */
import type { SetupModel, StencilView } from '@features/widgets';
import { nextEventOf, type EventsPageData, type EventsPageEvent } from '../data/eventsPageData';
import {
  SUMMARY_LINE,
  countText,
  dayLabel,
  readNotReady,
  type FaceModel,
  type FaceSize,
} from './faceModel';

export const COLLATERAL_EMPTY = 'Create an event to lay out print pieces and name badges.';
export const COLLATERAL_PIECES = [
  'Program, 4 pages',
  'Name badges',
  'Table cards',
  'Auction paddles',
] as const;

export interface CollateralReady {
  eventId: string;
  eventTitle: string;
  eventDate: string;
  headline: string;
  letterheadLine: string;
  pieces: string[];
}
export type CollateralFace = FaceModel<CollateralReady>;
export type CollateralFaceInput = Pick<EventsPageData, 'events' | 'letterhead' | 'reads'>;

const latestEvent = (events: readonly EventsPageEvent[]): EventsPageEvent | null =>
  [...events].sort(
    (a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime(),
  )[0] ?? null;

function formatLetterhead({ name, ein }: EventsPageData['letterhead']): string {
  if (name && ein) return `${name} · EIN ${ein}`;
  if (name) return `${name} · EIN not on file in Settings`;
  if (ein) return `Organization name not on file · EIN ${ein}`;
  return 'Organization name and EIN are not on file in Settings.';
}

export function collateralFace(
  input: CollateralFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): CollateralFace {
  const notReady = readNotReady(input.reads.workspace, 'Could not load your events.');
  if (notReady) return notReady;
  const event = nextEventOf(input.events, now) ?? latestEvent(input.events);
  if (!event) return { state: 'empty', sentence: COLLATERAL_EMPTY };
  return {
    state: 'ready',
    eventId: event.id,
    eventTitle: event.title,
    eventDate: dayLabel(new Date(event.event_date)),
    headline: `Print kit for ${event.title}`,
    letterheadLine: formatLetterhead(input.letterhead),
    pieces: size === '1x1' ? [] : [...COLLATERAL_PIECES],
  };
}

/** Maps `CollateralFace` onto `SetupModel`, hiding event title and org EIN at `summary`. */
export function collateralSetupModel(
  face: CollateralFace,
  input: Pick<CollateralFaceInput, 'letterhead'>,
  view: StencilView,
  run: () => void,
): SetupModel {
  const start = { label: 'Open print kit', run };
  if (face.state !== 'ready') {
    return {
      title: 'Event print kit',
      message: face.state === 'empty' ? face.sentence : 'Could not load your events.',
      start,
    };
  }
  const letterheadDone = Boolean(input.letterhead.name && input.letterhead.ein);
  if (view.visibility === 'summary') {
    return {
      title: 'Event print kit',
      message: `${countText(COLLATERAL_PIECES.length)} print pieces ready. ${SUMMARY_LINE}`,
      start,
      steps: [
        { label: 'Organization letterhead on file', done: letterheadDone },
        { label: 'Print pieces ready to lay out', done: false },
      ],
    };
  }
  return {
    title: face.headline,
    message: `${face.eventDate} · ${face.letterheadLine}`,
    start,
    steps: [
      { label: 'Organization letterhead on file', done: letterheadDone },
      ...COLLATERAL_PIECES.map((label) => ({ label, done: false })),
    ],
  };
}
