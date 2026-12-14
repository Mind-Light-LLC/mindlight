/** Auction (`auction`): donated lots for the next event or in the catalog. Pure. */
import type { PipelineModel, StencilView } from '@features/widgets';
import {
  auctionStatusLabel,
  cartItems,
  catalogInventory,
} from '../../tabs/AuctionSubsection/auctionCart';
import type { AuctionItem } from '../../tabs/AuctionSubsection/types';
import { nextEventOf, type EventsPageData } from '../data/eventsPageData';
import {
  SUMMARY_LINE,
  countText,
  plural,
  readNotReady,
  type FaceFigure,
  type FaceModel,
  type FaceSize,
} from './faceModel';

export const AUCTION_FAILED = 'Could not load your auction catalog.';
export const AUCTION_EMPTY = 'No auction lots in the catalog yet.';
export const ALL_LOTS_SOLD = 'Every lot on record is sold';

export interface AuctionLotRow {
  id: string;
  title: string;
  status: string;
  startingBid: string;
}
export interface AuctionReady {
  figure: FaceFigure | null;
  headline: string;
  line: string;
  rows: AuctionLotRow[];
  hiddenCount: number;
}
export type AuctionFace = FaceModel<AuctionReady>;
export type AuctionFaceInput = Pick<EventsPageData, 'events' | 'auctionItems' | 'reads'>;

const ROW_LIMITS: Record<FaceSize, number> = { '1x1': 0, wide: 3, tall: 4, large: 4 };
const bidLabel = (raw: string): string => {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0
    ? `$${Math.round(n).toLocaleString('en-US')}`
    : 'No opening bid';
};
const rowOf = (i: AuctionItem): AuctionLotRow => ({
  id: i.id,
  title: i.title,
  status: auctionStatusLabel(i.status),
  startingBid: bidLabel(i.startingBid),
});

export function auctionFace(
  input: AuctionFaceInput,
  size: FaceSize,
  now: Date = new Date(),
): AuctionFace {
  const notReady = readNotReady(input.reads.auction, AUCTION_FAILED);
  if (notReady) return notReady;
  if (input.auctionItems === null) return { state: 'failed', sentence: AUCTION_FAILED };
  const items = input.auctionItems;
  if (items.length === 0) return { state: 'empty', sentence: AUCTION_EMPTY };

  const nextEvent = input.reads.workspace.state === 'ready' ? nextEventOf(input.events, now) : null;
  const eventLots = nextEvent ? cartItems(items, nextEvent.id) : [];
  const catalogLots = catalogInventory(items);
  const unsoldLots = items.filter((i) => i.status !== 'Sold');
  const scope = eventLots.length > 0 ? eventLots : unsoldLots.length > 0 ? unsoldLots : items;

  const listed = scope.filter((i) => i.status === 'Active').length;
  const drafts = scope.filter((i) => i.status === 'Draft').length;
  const sold = items.filter((i) => i.status === 'Sold').length;
  const totalWord = plural(items.length, 'lot', 'lots');

  const figure: FaceFigure | null =
    eventLots.length > 0
      ? { value: eventLots.length, unit: `of ${items.length} ${totalWord} for next event` }
      : unsoldLots.length > 0
        ? { value: unsoldLots.length, unit: `of ${items.length} ${totalWord} open` }
        : null;
  const headline =
    eventLots.length > 0 && nextEvent
      ? `${eventLots.length} for ${nextEvent.title}`
      : unsoldLots.length > 0
        ? `${unsoldLots.length} ${plural(unsoldLots.length, 'lot', 'lots')} in catalog`
        : ALL_LOTS_SOLD;

  const parts = [
    `${listed} listed`,
    `${drafts} ${plural(drafts, 'draft', 'drafts')}`,
    ...(eventLots.length > 0 && catalogLots.length > 0 ? [`${catalogLots.length} in catalog`] : []),
    ...(sold > 0 ? [`${sold} sold`] : []),
  ];
  const limit = ROW_LIMITS[size];
  const rows = scope.slice(0, limit).map(rowOf);
  return {
    state: 'ready',
    figure,
    headline,
    line: `${parts.join(' · ')}.`,
    rows,
    hiddenCount: limit === 0 ? 0 : Math.max(0, scope.length - rows.length),
  };
}

function positiveNumber(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function stageAmount(items: readonly AuctionItem[]): string | undefined {
  const sum = items.reduce(
    (acc, item) => acc + (positiveNumber(item.value) || positiveNumber(item.startingBid)),
    0,
  );
  return sum > 0 ? `$${Math.round(sum).toLocaleString('en-US')}` : undefined;
}

/** Maps `AuctionFace` onto a 3-stage `PipelineModel` (`Draft`, `Listed`, `Sold`). */
export function auctionPipelineModel(
  face: AuctionFace,
  input: Pick<AuctionFaceInput, 'auctionItems'>,
  view: StencilView,
): PipelineModel {
  const action = { label: 'Open auction catalog' };
  if (face.state !== 'ready' || input.auctionItems === null) {
    return {
      stages: [
        { id: 'draft', label: 'Draft', count: 0 },
        { id: 'active', label: 'Listed', count: 0 },
        { id: 'sold', label: 'Sold', count: 0 },
      ],
      line: face.state === 'failed' ? AUCTION_FAILED : AUCTION_EMPTY,
      zeroLine: AUCTION_EMPTY,
      action,
    };
  }
  const items = input.auctionItems;
  const draftItems = items.filter((item) => item.status === 'Draft');
  const activeItems = items.filter((item) => item.status === 'Active');
  const soldItems = items.filter((item) => item.status === 'Sold');
  const stage = (id: string, label: string, list: readonly AuctionItem[]) => {
    const amount = stageAmount(list);
    return { id, label, count: list.length, ...(amount ? { amount } : {}) };
  };
  const summaryLine = `${countText(items.length)} ${plural(items.length, 'lot', 'lots')} across 3 stages. ${SUMMARY_LINE}`;
  return {
    stages: [
      stage('draft', 'Draft', draftItems),
      stage('active', 'Listed', activeItems),
      stage('sold', 'Sold', soldItems),
    ],
    line: view.visibility === 'summary' ? summaryLine : `${face.headline} · ${face.line}`,
    zeroLine: AUCTION_EMPTY,
    action,
  };
}
