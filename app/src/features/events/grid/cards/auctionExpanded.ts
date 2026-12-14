/**
 * Expanded `kanban-board` model for the `auction` card.
 * Organizes auction lots across Draft, Listed, and Sold lanes, supports scope filtering
 * (all, catalog, next event), and routes governed lot declarations through `eventsApi`.
 */
import { useMemo, useState } from 'react';
import { eventsApi } from '@api';
import * as W from '@features/widgets';
import { cartItems, catalogInventory } from '../../tabs/AuctionSubsection/auctionCart';
import type { AuctionItem } from '../../tabs/AuctionSubsection/types';
import { nextEventOf } from '../data/eventsPageData';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { AUCTION_EMPTY, AUCTION_FAILED } from './auctionFace';
import { SUMMARY_LINE, countText, plural } from './faceModel';
import { useEventsCardDoors } from './primaryCards';

type ScopeLens = 'all' | 'catalog' | 'event';
type StageKey = 'draft' | 'active' | 'sold';

const LANE_DEFS: readonly { id: StageKey; title: string; status: AuctionItem['status'] }[] = [
  { id: 'draft', title: 'Draft', status: 'Draft' },
  { id: 'active', title: 'Listed', status: 'Active' },
  { id: 'sold', title: 'Sold', status: 'Sold' },
];

function bidAmountOf(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function bidLabel(raw: string): string {
  const n = bidAmountOf(raw);
  return n > 0 ? W.compactSlotMoney(n, 'pill') : 'No bid';
}

export function useAuctionExpandedModel(ctx: W.ExpandedStencilContext): W.KanbanBoardModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const [scope, setScope] = useState<ScopeLens>('all');
  const [statusOverrides, setStatusOverrides] = useState<Record<string, AuctionItem['status']>>({});
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const summary = ctx.visibility === 'summary';
  const read = data.reads.auction;
  const focusEventId = doors.auctionFocusEventId ?? nextEventOf(data.events, now)?.id ?? null;

  const itemsWithOverrides = useMemo<AuctionItem[]>(() => {
    const raw = data.auctionItems ?? [];
    return raw.map((item) => ({
      ...item,
      status: statusOverrides[item.id] ?? item.status,
    }));
  }, [data.auctionItems, statusOverrides]);

  const scopedItems = useMemo(() => {
    if (scope === 'catalog') return catalogInventory(itemsWithOverrides);
    if (scope === 'event' && focusEventId) return cartItems(itemsWithOverrides, focusEventId);
    return itemsWithOverrides;
  }, [focusEventId, itemsWithOverrides, scope]);

  const focusedStage = ctx.initialFilter?.category;

  const lanes: W.KanbanBoardModel['lanes'] = useMemo(() => {
    return LANE_DEFS.map((lane) => {
      const laneItems = scopedItems.filter((item) => item.status === lane.status);
      const laneTotal = laneItems.reduce((sum, item) => sum + bidAmountOf(item.startingBid), 0);
      const totalLabel =
        laneTotal > 0
          ? W.compactSlotMoney(laneTotal, 'pill')
          : `${countText(laneItems.length)} ${plural(laneItems.length, 'lot', 'lots')}`;
      return {
        id: lane.id,
        title: lane.title,
        totalLabel,
        active: focusedStage === lane.id,
        cards: laneItems.map((item, idx) => ({
          id: item.id,
          title: W.clampStencilText(summary ? `Lot ${idx + 1}` : item.title, 'rowTitle'),
          subtitle: W.clampStencilText(
            summary ? SUMMARY_LINE : item.donor?.trim() || 'Auction catalog',
            'calloutNote',
          ),
          amount: bidLabel(item.startingBid),
          tag: W.clampStencilText(item.eventId ? 'Event night' : 'Catalog', 'chip'),
        })),
      };
    });
  }, [focusedStage, scopedItems, summary]);

  const activeLot =
    scopedItems.find((item) => item.id === selectedLotId) ??
    scopedItems.find((item) => item.status === 'Draft') ??
    null;

  const totalLots = scopedItems.length;
  const totalBidValue = scopedItems.reduce((sum, item) => sum + bidAmountOf(item.startingBid), 0);

  const headerActions: W.ExpandedAction[] = summary
    ? []
    : read.state === 'failed'
      ? [{ id: 'retry-auction', label: 'Retry', tone: 'primary' }]
      : [
          ...(activeLot && activeLot.status === 'Draft'
            ? [
                {
                  id: 'declare-lot',
                  label: 'List lot',
                  tone: 'primary' as const,
                  confirm: {
                    prompt: `List "${activeLot.title}" on the active auction sheet?`,
                    confirmLabel: 'List lot',
                  },
                },
              ]
            : []),
          ...(activeLot && activeLot.status === 'Active'
            ? [
                {
                  id: 'return-lot',
                  label: 'Return to catalog',
                  tone: 'outline' as const,
                  confirm: {
                    prompt: `Return "${activeLot.title}" to the draft catalog?`,
                    confirmLabel: 'Return lot',
                  },
                },
              ]
            : []),
          { id: 'open-paddles', label: 'Auction paddles', tone: 'outline' as const },
          ...(focusEventId && doors.onSelectEvent
            ? [{ id: 'open-event', label: 'Open event', tone: 'quiet' as const }]
            : []),
        ];

  return {
    headline: `${countText(totalLots)} ${plural(totalLots, 'lot', 'lots')}`,
    headlineDelta: totalBidValue > 0 ? W.compactSlotMoney(totalBidValue, 'pill') : undefined,
    statusPill: scope === 'catalog' ? 'Catalog' : scope === 'event' ? 'Next event' : 'All lots',
    loading: read.state === 'loading',
    error: actionError ?? (read.state === 'failed' ? (read.error ?? AUCTION_FAILED) : undefined),
    zeroLine: AUCTION_EMPTY,
    lens: {
      activeId: scope,
      chips: [
        { id: 'all', label: 'All lots' },
        { id: 'catalog', label: 'Catalog' },
        ...(focusEventId ? [{ id: 'event', label: 'Next event' }] : []),
      ],
    },
    headerActions,
    lanes,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'catalog' || chipId === 'event')
        ) {
          setScope(chipId);
        }
      },
      onSelectItem: (itemId) => {
        setSelectedLotId(itemId);
      },
      onAction: async ({ actionId }) => {
        setActionError(null);
        if (actionId === 'retry-auction') {
          data.retry();
          return;
        }
        if (actionId === 'open-paddles') {
          ctx.open('collateral');
          return;
        }
        if (actionId === 'open-event' && focusEventId && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(focusEventId);
          return;
        }
        if (actionId === 'declare-lot' && activeLot) {
          const lotId = activeLot.id;
          const prevStatus = activeLot.status;
          setStatusOverrides((prev) => ({ ...prev, [lotId]: 'Active' }));
          const res = await eventsApi.declareAuctionItem(lotId);
          if (res?.error) {
            setStatusOverrides((prev) => ({ ...prev, [lotId]: prevStatus }));
            setActionError(res.error.message || 'Could not list auction lot.');
            return;
          }
          ctx.onDataMutated?.(['auction']);
          data.retry();
          return;
        }
        if (actionId === 'return-lot' && activeLot) {
          const lotId = activeLot.id;
          const prevStatus = activeLot.status;
          setStatusOverrides((prev) => ({ ...prev, [lotId]: 'Draft' }));
          const res = await eventsApi.returnAuctionItemToCatalog(lotId);
          if (res?.error) {
            setStatusOverrides((prev) => ({ ...prev, [lotId]: prevStatus }));
            setActionError(res.error.message || 'Could not return auction lot to catalog.');
            return;
          }
          ctx.onDataMutated?.(['auction']);
          data.retry();
        }
      },
    },
  };
}
