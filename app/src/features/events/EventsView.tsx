/**
 * EventsView orchestrator component.
 *
 * Renders the V8 Events card page (`EventsCardPage`) directly while preserving:
 * - Single-event detail drill-in (`EventManager`)
 * - EventCreator modal flow with resource-limit gating and image upload
 * - Inbound Phil UI action handoff (`consumePhilUiActionHandoff` + `PHIL_UI_ACTION_EVENT`)
 */
import React, { useEffect, useState } from 'react';
import { eventsApi, uploadWorkspaceFile } from '@api';
import { useToast } from '@components/ui/Toast';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { consumePhilUiActionHandoff, PHIL_UI_ACTION_EVENT } from '@features/phil';
import { useResourceLimit } from '@hooks/useResourceLimit';
import { useStripeCheckout } from '@hooks/useStripeCheckout';
import EventCreator, { type EventCreatorSubmitData } from './event-creator';
import { nextSurfaceAfterCreate } from './tabs/AuctionSubsection/auctionCart';
import { EVENTS_ROOT_PROPS } from './theme/workspaceTokens';

const EventsCardPage = React.lazy(
  () =>
    // eslint-disable-next-line no-restricted-syntax -- keep card grid libraries in their own chunk
    import('./grid/EventsCardPage'),
);

interface PhilCreationAction {
  type?: string;
  entityKind?: string;
  prefill?: Record<string, unknown> | null;
}

interface EventsViewProps {
  onSelectEvent?: (eventId: string) => void;
  selectedEventId?: string | null;
  EventManager?: React.ComponentType<Record<string, unknown>> | null;
  routeTabId?: string | null;
  [key: string]: unknown;
}

const EventsView: React.FC<EventsViewProps> = ({
  onSelectEvent,
  selectedEventId,
  EventManager,
  routeTabId = null,
  ...eventManagerProps
}) => {
  const { events, rsvps, tickets, nonprofit, refresh: onRefresh } = useWorkspaceData();
  const { isDemoMode } = useWorkspace();
  const toast = useToast();
  const [showCreator, setShowCreator] = useState(false);
  const [creatorInitialData, setCreatorInitialData] = useState<Record<string, unknown> | null>(
    null,
  );
  const [auctionFocusEventId, setAuctionFocusEventId] = useState<string | null>(null);

  const activeCount = events.filter((e) => !e.id?.toString().startsWith('mock')).length;
  const { canCreate } = useResourceLimit('events', activeCount);
  const { redirectToCheckout } = useStripeCheckout(nonprofit?.id);

  useEffect(() => {
    const openFromPhilAction = (action: PhilCreationAction | null | undefined) => {
      if (action?.type !== 'open_creation_flow' || action?.entityKind !== 'event') return;
      if (!canCreate && !isDemoMode) {
        redirectToCheckout('pro');
        return;
      }
      setCreatorInitialData(action.prefill ?? null);
      setShowCreator(true);
    };

    openFromPhilAction(
      consumePhilUiActionHandoff(
        (a) => a.type === 'open_creation_flow' && a.entityKind === 'event',
      ) as PhilCreationAction | null,
    );
    const handlePhilUiAction = (event: Event) => {
      const detail = (event as CustomEvent<{ action?: PhilCreationAction }>).detail;
      openFromPhilAction(detail?.action);
    };
    window.addEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
    return () => window.removeEventListener(PHIL_UI_ACTION_EVENT, handlePhilUiAction);
  }, [canCreate, isDemoMode, redirectToCheckout]);

  if (selectedEventId && EventManager) {
    return (
      <EventManager
        selectedEventId={selectedEventId}
        events={events}
        tickets={tickets}
        rsvps={rsvps}
        {...eventManagerProps}
      />
    );
  }

  if (nonprofit?.id === 'unclaimed-user-dashboard') {
    return (
      <div {...EVENTS_ROOT_PROPS} role="status" aria-busy="true" aria-label="Loading Events cards">
        <span className="sr-only">Loading Events cards</span>
      </div>
    );
  }

  const closeCreator = () => {
    setShowCreator(false);
    setCreatorInitialData(null);
  };

  const handleEventImageUpload = async (file: File) => {
    if (!file || !nonprofit?.id) return null;
    const uploaded = await uploadWorkspaceFile({
      nonprofitId: nonprofit.id,
      file,
      source: 'event_header',
      discipline: 'events',
      title: file.name,
    });
    if (uploaded.error || !uploaded.data) {
      console.error('Error uploading event image:', uploaded.error?.message);
      toast.error('Image upload failed');
      return null;
    }
    return uploaded.data.publicUrl;
  };

  const handleCreateEvent = async (
    eventData: EventCreatorSubmitData & { ticket_types?: Array<Record<string, unknown>> },
  ) => {
    try {
      const finalImageUrl = eventData.header_image_url || null;
      const isVirtual = Boolean(eventData.is_virtual);
      const maxCapRaw = eventData.max_capacity;
      const priceRaw = eventData.ticket_price;
      const payload = {
        nonprofit_id: nonprofit?.id,
        title: eventData.title,
        event_date: eventData.event_date,
        location: isVirtual ? null : eventData.location,
        latitude: eventData.latitude || null,
        longitude: eventData.longitude || null,
        description: eventData.description || '',
        header_image_url: finalImageUrl,
        image_url: finalImageUrl,
        max_capacity: maxCapRaw ? parseInt(String(maxCapRaw), 10) : null,
        event_type: eventData.event_type || 'free',
        ticket_price: eventData.event_type === 'paid' ? parseFloat(String(priceRaw)) : 0,
        is_virtual: isVirtual,
        virtual_link: isVirtual ? eventData.virtual_link : null,
        is_public: eventData.is_public !== false,
        status: 'upcoming',
        venue: eventData.venue || eventData.location || '',
        event_metadata: eventData.event_metadata || {},
      };

      const { data: created, error } = await eventsApi.create(payload);
      if (error) {
        console.error('Event creation error:', error);
        toast.error('Failed to create event: ' + (error.message || 'Unknown error'));
        return;
      }

      const closeCreated = () => {
        closeCreator();
        const next = nextSurfaceAfterCreate(
          typeof eventData.kind === 'string' ? eventData.kind : null,
          created?.id,
        );
        if (next) setAuctionFocusEventId(next.eventId);
      };

      const ticketTypes = Array.isArray(eventData.ticket_types) ? eventData.ticket_types : [];
      if (created?.id && ticketTypes.length > 0) {
        const { error: typesError } = await eventsApi.createTicketTypes(
          created.id,
          nonprofit?.id,
          ticketTypes,
        );
        if (typesError) {
          console.error('Ticket type creation error:', typesError);
          toast.partial('Event saved', 'The ticket types did not. Add them from the event.');
          closeCreated();
          if (onRefresh) onRefresh();
          return;
        }
      }

      toast.success('Event created successfully');
      closeCreated();
      if (onRefresh) onRefresh();
      else window.location.reload();
    } catch (err) {
      console.error('Event creation exception:', err);
      toast.error('Something went wrong creating the event');
    }
  };

  const openCreator = (initialData: Record<string, unknown> | null = null) => {
    if (!canCreate && !isDemoMode) {
      redirectToCheckout('pro');
      return;
    }
    setCreatorInitialData(initialData);
    setShowCreator(true);
  };

  return (
    <div {...EVENTS_ROOT_PROPS} style={{ display: 'contents' }}>
      <React.Suspense fallback={null}>
        <EventsCardPage
          nonprofitId={nonprofit?.id ?? ''}
          routeTabId={routeTabId}
          onSelectEvent={onSelectEvent}
          onCreateEvent={() => openCreator(null)}
          auctionFocusEventId={auctionFocusEventId}
        />
      </React.Suspense>
      {showCreator ? (
        <EventCreator
          nonprofit={nonprofit}
          onSubmit={handleCreateEvent}
          onCancel={closeCreator}
          onImageUpload={handleEventImageUpload}
          initialData={creatorInitialData}
          mode="modal"
        />
      ) : null}
    </div>
  );
};

export default EventsView;
