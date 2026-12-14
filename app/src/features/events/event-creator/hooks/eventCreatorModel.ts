import { EVENT_KINDS, toTicketTypeRows, type DraftTicketType } from '../composer/eventPresets';

export const EMPTY_EVENT_DATA = {
  title: '',
  event_date: '',
  start_time: '',
  end_time: '',
  location: '',
  /** Point-of-interest name when the geocoder gives one ("Fox Theatre"). */
  venue: '',
  latitude: null,
  longitude: null,
  description: '',
  header_image_url: '',
  event_theme: '',
  max_capacity: '',
  event_type: 'free',
  ticket_price: '',
  is_virtual: false,
  virtual_link: '',
  is_public: true,
  custom_link: '',
  playlist_url: '',
  dress_code: '',
  food_situation: '',
  parking_info: '',
  parking_lat: null,
  parking_lng: null,
  registry_url: '',
  accommodations: '',
  additional_info: '',
  fundraiser_goal: '',
  raffle_items: [],
};

interface EventFeatureData {
  parking_pin?: { lat?: number; lng?: number } | null;
  parking?: string;
  registry_url?: string;
  accommodations?: string;
}

interface EventMetadata {
  kind?: string | null;
  feature_data?: EventFeatureData;
  features?: unknown[];
}

/**
 * The prefill shape Phil hands over on an `open_creation_flow` action.
 *
 * Phil is a language model reporting a draft, so the same fact arrives under
 * several plausible names depending on how the turn went: a title may be
 * `title` or `name`, a date may be `event_date` or `date`, a price may be
 * `ticket_price` or `price`. Every alias listed here is accepted, because the
 * alternative is a field Phil filled in silently landing empty in the composer.
 */
export interface InitialEventData {
  event_metadata?: EventMetadata;
  title?: string;
  name?: string;
  eventType?: string;
  event_type?: string;
  type?: string;
  /** The composer's kind chip, so a Phil draft opens with one already lit. */
  kind?: string;
  event_kind?: string;
  location?: string;
  venueName?: string;
  venueAddress?: string;
  venue?: string;
  latitude?: number | null;
  longitude?: number | null;
  description?: string;
  summary?: string;
  /** Local `YYYY-MM-DD`, or a full ISO timestamp, which is split below. */
  event_date?: string;
  date?: string;
  start_time?: string;
  startTime?: string;
  end_time?: string;
  endTime?: string;
  ticket_price?: string | number;
  price?: string | number;
  max_capacity?: string | number;
  capacity?: string | number;
  is_public?: boolean;
  is_virtual?: boolean;
  virtual_link?: string;
  parking_info?: string;
  parking_lat?: number | null;
  parking_lng?: number | null;
  registry_url?: string;
  accommodations?: string;
}

const asText = (value: string | number | undefined | null): string =>
  value === null || value === undefined || value === '' ? '' : String(value);

const splitDateTime = (raw: string | undefined): { date: string; time: string } => {
  if (!raw) return { date: '', time: '' };
  const [datePart, timePart] = raw.split('T');
  return {
    date: (datePart || '').slice(0, 10),
    time: timePart ? timePart.slice(0, 5) : '',
  };
};

export const normalizeInitialEventData = (initialData: InitialEventData = {}) => {
  const fd: EventFeatureData = initialData.event_metadata?.feature_data || {};
  const pin = fd.parking_pin;
  const pinLat = pin && typeof pin === 'object' && typeof pin.lat === 'number' ? pin.lat : null;
  const pinLng = pin && typeof pin === 'object' && typeof pin.lng === 'number' ? pin.lng : null;

  const when = splitDateTime(initialData.event_date || initialData.date);
  const explicitStart = initialData.start_time || initialData.startTime || '';

  return {
    ...EMPTY_EVENT_DATA,
    ...initialData,
    title: initialData.title || initialData.name || '',
    event_type: initialData.eventType || initialData.event_type || initialData.type || 'free',
    location: initialData.location || initialData.venueName || initialData.venueAddress || '',
    venue: initialData.venue || initialData.venueName || '',
    latitude: typeof initialData.latitude === 'number' ? initialData.latitude : null,
    longitude: typeof initialData.longitude === 'number' ? initialData.longitude : null,
    description: initialData.description || initialData.summary || '',
    event_date: when.date,
    start_time: explicitStart || when.time,
    end_time: initialData.end_time || initialData.endTime || '',
    ticket_price: asText(initialData.ticket_price ?? initialData.price),
    max_capacity: asText(initialData.max_capacity ?? initialData.capacity),
    is_public: initialData.is_public !== false,
    is_virtual: initialData.is_virtual === true,
    virtual_link: initialData.virtual_link || '',
    parking_info: fd.parking || initialData.parking_info || '',
    parking_lat: pinLat ?? initialData.parking_lat ?? null,
    parking_lng: pinLng ?? initialData.parking_lng ?? null,
    registry_url: fd.registry_url || initialData.registry_url || '',
    accommodations: fd.accommodations || initialData.accommodations || '',
  };
};

export function matchEventKindId(kind: string | null | undefined): string | null {
  const requestedKind = String(kind ?? '')
    .trim()
    .toLowerCase();
  if (!requestedKind) return null;
  const matched = EVENT_KINDS.find(
    (row) => row.id === requestedKind || row.label.toLowerCase() === requestedKind,
  );
  return matched?.id ?? null;
}

export function missingEventDraftFields(eventData: {
  title: string;
  event_date: string;
  start_time: string;
  is_virtual: boolean;
  location: string;
  virtual_link: string;
}): string[] {
  const errors: string[] = [];
  if (!eventData.title.trim()) errors.push('Event name is required');
  if (!eventData.event_date) errors.push('Date is required');
  if (!eventData.start_time) errors.push('Start time is required');
  if (!eventData.is_virtual && !eventData.location.trim()) {
    errors.push('Location is required for in-person events');
  }
  if (eventData.is_virtual && !eventData.virtual_link.trim()) {
    errors.push('Link is required for virtual events');
  }
  return errors;
}

export function buildEventSubmitPayload({
  eventData,
  kindId,
  ticketTypes,
  activeFeatures,
}: {
  eventData: typeof EMPTY_EVENT_DATA;
  kindId: string | null;
  ticketTypes: DraftTicketType[];
  activeFeatures: unknown[];
}) {
  const combinedDate =
    eventData.event_date && eventData.start_time
      ? `${eventData.event_date}T${eventData.start_time}:00`
      : eventData.event_date;

  return {
    ...eventData,
    kind: kindId,
    ticket_types: toTicketTypeRows(ticketTypes),
    header_image_url: eventData.header_image_url?.startsWith('data:')
      ? null
      : eventData.header_image_url,
    event_date: combinedDate,
    latitude: eventData.is_public ? eventData.latitude : null,
    longitude: eventData.is_public ? eventData.longitude : null,
    event_metadata: {
      kind: kindId,
      features: activeFeatures,
      event_theme: eventData.event_theme || null,
      end_time: eventData.end_time || null,
      feature_data: {
        custom_link: eventData.custom_link,
        playlist: eventData.playlist_url,
        dress_code: eventData.dress_code,
        food: eventData.food_situation,
        parking: eventData.parking_info,
        parking_pin:
          typeof eventData.parking_lat === 'number' && typeof eventData.parking_lng === 'number'
            ? { lat: eventData.parking_lat, lng: eventData.parking_lng }
            : null,
        registry_url: eventData.registry_url,
        accommodations: eventData.accommodations,
        info: eventData.additional_info,
        fundraiser_goal: eventData.fundraiser_goal,
        raffle_items: eventData.raffle_items,
      },
    },
  };
}
