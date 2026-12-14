/**
 * Expanded `media-gallery` model for the `collateral` ("Print and Collateral") card.
 * Shows the 4 print kit items for the selected event with organization letterhead
 * readiness and summary-tier redaction of event titles and EIN.
 */
import { useMemo, useState } from 'react';
import * as W from '@features/widgets';
import { resolveEventHeroImage } from '../../utils/eventDisplayUtils';
import { nextEventOf, type EventsPageEvent } from '../data/eventsPageData';
import { useEventsPageData } from '../data/EventsPageDataProvider';
import { COLLATERAL_EMPTY, COLLATERAL_PIECES, collateralFace } from './collateralFace';
import { SUMMARY_LINE, countText, dayLabel, plural } from './faceModel';
import { useEventsCardDoors } from './primaryCards';

const PIECE_DESCRIPTIONS: Record<string, string> = {
  'Program, 4 pages': 'Schedule, speakers, and sponsor acknowledgments on letterhead.',
  'Name badges': 'Guest check-in badges paired with table and paddle numbers.',
  'Table cards': 'Numbered table tents with QR giving and Wi-Fi notes.',
  'Auction paddles': 'Bid paddles matched to the auction catalog and spotter sheet.',
};

function latestEventOf(events: readonly EventsPageEvent[]): EventsPageEvent | null {
  return (
    [...events].sort(
      (a, b) => new Date(b.event_date).getTime() - new Date(a.event_date).getTime(),
    )[0] ?? null
  );
}

export function useCollateralExpandedModel(ctx: W.ExpandedStencilContext): W.MediaGalleryModel {
  const data = useEventsPageData();
  const doors = useEventsCardDoors();
  const now = useMemo(() => doors.now ?? new Date(), [doors.now]);
  const defaultEvent = useMemo(
    () => nextEventOf(data.events, now) ?? latestEventOf(data.events),
    [data.events, now],
  );
  const [selectedEventId, setSelectedEventId] = useState<string>(
    () => ctx.initialFilter?.item ?? defaultEvent?.id ?? '',
  );

  const summary = ctx.visibility === 'summary';
  const read = data.reads.workspace;
  const face = useMemo(() => collateralFace(data, 'wide', now), [data, now]);
  const activeEvent = data.events.find((ev) => ev.id === selectedEventId) ?? defaultEvent ?? null;
  const letterheadReady = Boolean(data.letterhead.name && data.letterhead.ein);
  const heroImage =
    activeEvent && !summary ? (resolveEventHeroImage(activeEvent) ?? undefined) : undefined;

  const items: W.MediaGalleryModel['items'] = useMemo(() => {
    if (!activeEvent || read.state !== 'ready') return [];
    const dateText = dayLabel(new Date(activeEvent.event_date));
    const letterheadMeta = summary
      ? SUMMARY_LINE
      : face.state === 'ready'
        ? `${dateText} · ${face.letterheadLine}`
        : dateText;
    return COLLATERAL_PIECES.map((piece, idx) => ({
      id: `${activeEvent.id}-piece-${idx}`,
      imageUrl: heroImage,
      eyebrow: letterheadReady ? 'LETTERHEAD READY' : 'LETTERHEAD NEEDED',
      title: W.clampStencilText(piece, 'rowTitle'),
      meta: W.clampStencilText(
        summary ? letterheadMeta : (PIECE_DESCRIPTIONS[piece] ?? letterheadMeta),
        'calloutNote',
      ),
      metric: 'Not saved',
      action: {
        id: 'open-event',
        label: doors.onSelectEvent ? 'Open event' : 'View kit',
        tone: idx === 0 ? 'primary' : 'outline',
      },
    }));
  }, [activeEvent, doors.onSelectEvent, face, heroImage, letterheadReady, read.state, summary]);

  const lens: W.ExpandedChipGroup | undefined =
    !summary && data.events.length > 1
      ? {
          activeId: activeEvent?.id ?? '',
          chips: data.events.slice(0, 4).map((ev, idx) => ({
            id: ev.id,
            label: W.clampStencilText(ev.title || `Event ${idx + 1}`, 'chip'),
          })),
        }
      : undefined;

  const headerActions: W.ExpandedAction[] = summary
    ? []
    : [
        ...(activeEvent && doors.onSelectEvent
          ? [{ id: 'open-event', label: 'Manage event', tone: 'outline' as const }]
          : []),
        ...(doors.onCreateEvent
          ? [{ id: 'create-event', label: 'New event', tone: 'quiet' as const }]
          : []),
      ];

  return {
    headline: `${countText(items.length)} ${plural(items.length, 'piece', 'pieces')}`,
    statusPill: letterheadReady ? 'Letterhead ready' : 'Needs EIN',
    loading: read.state === 'loading',
    error: read.state === 'failed' ? (read.error ?? 'Could not load your events.') : undefined,
    zeroLine: COLLATERAL_EMPTY,
    lens,
    headerActions,
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setSelectedEventId(chipId);
      },
      onAction: ({ actionId }) => {
        if (actionId === 'open-event' && activeEvent && doors.onSelectEvent) {
          ctx.collapse();
          doors.onSelectEvent(activeEvent.id);
        }
        if (actionId === 'create-event' && doors.onCreateEvent) {
          ctx.collapse();
          doors.onCreateEvent();
        }
      },
    },
  };
}
