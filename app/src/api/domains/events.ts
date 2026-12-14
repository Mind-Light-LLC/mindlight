import api from '@api/client';
import {
  groupTicketSeatsIntoOrders,
  normalizeTicketOrder,
  normalizeTicketSeat,
} from '@/lib/ticketing';
import { broadcastDashboardEntityCreated, withCurrentUserAsCreator } from './entityCreation';

const EVENT_TICKET_EVENT_SELECT =
  '*, nonprofit_events(title, event_date, image_url, location, nonprofits:nonprofits_public!nonprofit_id(name, logo_url))';

const buildTicketOrdersFromResponses = (ordersRes, ticketsRes) => {
  const orders = groupTicketSeatsIntoOrders(ticketsRes?.data || [], ordersRes?.data || []);
  return {
    data: orders,
    error: ordersRes?.error || ticketsRes?.error || null,
  };
};

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * EVENTS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const eventsApi = {
  /**
   * List ALL events globally with their nonprofit info (for map views).
   */
  listGlobal: () =>
    api.query('nonprofit_events', (q: any) =>
      q
        .select(
          '*, nonprofits:nonprofits_public!nonprofit_id(name, logo_url, quality_tier, category)',
        )
        .order('event_date', { ascending: true }),
    ),

  /**
   * Fetch a single event with its nonprofit data (public event page).
   */
  getWithNonprofit: (eventId) =>
    api.query('nonprofit_events', (q: any) =>
      q.select('*, nonprofits:nonprofits_public!nonprofit_id(*)').eq('id', eventId).single(),
    ),

  /**
   * List RSVPs for a specific event (includes profile info).
   */
  listRsvps: (eventId) =>
    api.query('event_rsvps', (q: any) =>
      q.select('*, profiles:profiles_public(full_name, avatar_url)').eq('event_id', eventId),
    ),

  /**
   * Check if a user has RSVPed to a specific event.
   */
  checkRsvpStatus: (eventId, profileId) =>
    api.query('event_rsvps', (q: any) =>
      q.select('*').eq('event_id', eventId).eq('profile_id', profileId).single(),
    ),

  /**
   * RSVP to an event with optional metadata.
   */
  rsvp: (eventId, profileId, metadata = {}) =>
    api.create('event_rsvps', {
      event_id: eventId,
      profile_id: profileId,
      status: 'committed',
      metadata,
    }),

  /**
   * RSVP without an account.
   *
   * Goes through the `rsvp_as_guest` function rather than inserting a row,
   * because `event_rsvps` has no anonymous INSERT policy on purpose: a
   * table-level one would let a caller write any column, including claiming a
   * `profile_id`. The function is the single audited way in. It validates the
   * address, refuses events that are not public, published, upcoming, open, and
   * under capacity, and is idempotent per email, so a double tap on a slow
   * connection returns the same RSVP instead of an error.
   *
   * Returns the RSVP id.
   */
  rsvpAsGuest: (eventId: string, guest: { email: string; name?: string; phone?: string }) =>
    api.rpc('rsvp_as_guest', {
      p_event_id: eventId,
      p_guest_email: guest.email,
      p_guest_name: guest.name ?? null,
      p_guest_phone: guest.phone ?? null,
    }),

  /**
   * The admission tiers on offer for an event, cheapest-first by `sort_order`.
   *
   * Readable anonymously for an event that is public and published, which is
   * what lets the public event page show a price list. Inactive tiers are
   * filtered by RLS rather than here, so an anonymous caller cannot see a tier
   * the organizer has switched off.
   */
  listTicketTypes: (eventId: string) =>
    api.query('event_ticket_types', (q: any) =>
      q.select('*').eq('event_id', eventId).order('sort_order', { ascending: true }),
    ),

  /**
   * Create the tiers for an event, in the order the organizer arranged them.
   *
   * Called right after the event row exists, because a tier needs an event_id.
   * Returns `{ data: [], error: null }` for an event with no tiers so the
   * caller never has to special-case the common free-event path.
   */
  createTicketTypes: async (
    eventId: string,
    nonprofitId: string,
    types: Array<Record<string, unknown>>,
  ) => {
    if (!Array.isArray(types) || types.length === 0) return { data: [], error: null };
    return api.create(
      'event_ticket_types',
      types.map((type, index) => ({
        ...type,
        event_id: eventId,
        nonprofit_id: nonprofitId,
        sort_order: index,
      })),
    );
  },

  /**
   * Seats taken against a tier.
   *
   * ORG-SIDE ONLY. `event_ticket_type_sold` is SECURITY INVOKER over the
   * RLS-protected tickets table, so an anonymous caller gets 0 rather than a
   * real count. Do not drive a public "sold out" badge off this: it would read
   * as available on a full event. Exposing scarcity publicly is a deliberate
   * decision that has not been made yet.
   */
  ticketTypeSold: (ticketTypeId: string) =>
    api.rpc('event_ticket_type_sold', { p_ticket_type_id: ticketTypeId }),

  /**
   * List events for a nonprofit (dashboard context).
   */
  list: (nonprofitId: string) =>
    api.list('nonprofit_events', { nonprofit_id: nonprofitId }, { orderBy: 'event_date' }),

  /**
   * Private auction catalog entries for the workspace's nonprofit. RLS limits
   * this to active team members and the nonprofit owner.
   */
  listAuctionItems: (nonprofitId: string) =>
    api.list(
      'event_auction_items',
      { nonprofit_id: nonprofitId, deleted_at: null },
      { orderBy: 'created_at' },
    ),

  createAuctionItem: (item: Record<string, unknown>) => api.create('event_auction_items', item),

  updateAuctionItem: (itemId: string, item: Record<string, unknown>) =>
    api.update('event_auction_items', itemId, item),

  deleteAuctionItem: (itemId: string) =>
    api.update('event_auction_items', itemId, {
      deleted_at: new Date().toISOString(),
    }),

  /** Put a warehouse row onto a night, or pass null to unlink. */
  assignAuctionItemToEvent: (itemId: string, eventId: string | null) =>
    api.update('event_auction_items', itemId, { event_id: eventId }),

  /** Draft -> Active (Listed on the sheet). Does not open public bidding. */
  declareAuctionItem: (itemId: string) =>
    api.update('event_auction_items', itemId, { status: 'Active' }),

  /** Send an unsold lot back to the warehouse. */
  returnAuctionItemToCatalog: (itemId: string) =>
    api.update('event_auction_items', itemId, { event_id: null, status: 'Draft' }),

  /**
   * List events for a nonprofit in chronological order (public context).
   */
  listChronological: (nonprofitId: string) =>
    api.list(
      'nonprofit_events',
      { nonprofit_id: nonprofitId },
      {
        orderBy: 'event_date',
        ascending: true,
      },
    ),

  /**
   * Upcoming events for the viewer's nonprofit, soonest first, for the Home
   * "Needs you" inbox. Scoped to the org (nonprofit_id) and to events on or after
   * `fromIso` (caller passes the start of today). Returns only the inbox fields.
   * Cancelled events are excluded; the today-or-later cutoff is reconfirmed by the
   * pure inbox mapper with its injected clock.
   */
  listUpcomingForInbox: (nonprofitId: string, fromIso: string) =>
    api.query('nonprofit_events', (q: any) =>
      q
        .select('id, title, event_date, status')
        .eq('nonprofit_id', nonprofitId)
        .neq('status', 'cancelled')
        .gte('event_date', fromIso)
        .order('event_date', { ascending: true })
        .limit(25),
    ),

  /**
   * Create a new event for a nonprofit.
   */
  create: async (eventData) => {
    const payload = await withCurrentUserAsCreator(eventData);
    const result = await api.create('nonprofit_events', payload);

    if (result?.data) {
      broadcastDashboardEntityCreated({
        entityType: 'event',
        nonprofitId: result.data.nonprofit_id || payload.nonprofit_id,
        record: result.data,
      });
    }

    return result;
  },

  /**
   * Fetch tickets for a set of event IDs.
   */
  tickets: (eventIds) => api.list('event_tickets', { event_id: eventIds }),

  /**
   * Fetch RSVPs for a set of event IDs.
   */
  rsvps: (eventIds) =>
    api.list('event_rsvps', { event_id: eventIds }, { select: '*, profiles:profiles_public(*)' }),

  /**
   * List a user's RSVPs.
   */
  userRsvps: (profileId: string) =>
    api.list('event_rsvps', { profile_id: profileId }, { select: 'event_id' }),

  /**
   * RSVP to an event.
   */
  rsvpToEvent: (eventId, profileId) =>
    api.create('event_rsvps', { event_id: eventId, profile_id: profileId, status: 'committed' }),

  /**
   * Cancel an RSVP.
   */
  cancelRsvp: async (eventId, profileId) => {
    // Compound delete: match both event_id and profile_id
    const { error } = await api.supabase
      .from('event_rsvps')
      .delete()
      .eq('event_id', eventId)
      .eq('profile_id', profileId);

    if (error) throw error;
    return { error: null };
  },

  /**
   * Update an event field (e.g., status change).
   */
  updateField: (table, recordId, field, value) =>
    api.updateWhere(table, { id: recordId }, { [field]: value }),

  /**
   * Update event gallery images.
   */
  updateGallery: (eventId, galleryImages) =>
    api.updateWhere('nonprofit_events', { id: eventId }, { gallery_images: galleryImages }),

  /**
   * Create a ticket checkout session.
   */
  createTicketCheckout: (params: Record<string, unknown>) =>
    api.invoke('stripe-api', { action: 'ticket-checkout', ...params }),

  /**
   * List canonical ticket orders for a buyer wallet.
   */
  listBuyerTicketOrders: async (buyerId: string) => {
    const [ordersRes, ticketsRes] = await Promise.all([
      api.query('event_ticket_orders', (q: any) =>
        q
          .select(EVENT_TICKET_EVENT_SELECT)
          .eq('buyer_id', buyerId)
          .order('created_at', { ascending: false }),
      ),
      api.query('event_tickets', (q: any) =>
        q
          .select(EVENT_TICKET_EVENT_SELECT)
          .eq('buyer_id', buyerId)
          .order('created_at', { ascending: false }),
      ),
    ]);

    return buildTicketOrdersFromResponses(ordersRes, ticketsRes);
  },

  /**
   * Resolve one buyer order by order id.
   */
  getBuyerTicketOrder: async (orderId: string, buyerId: string) => {
    const [orderRes, ticketsRes] = await Promise.all([
      api.query('event_ticket_orders', (q: any) =>
        q.select(EVENT_TICKET_EVENT_SELECT).eq('id', orderId).eq('buyer_id', buyerId).single(),
      ),
      api.query('event_tickets', (q: any) =>
        q
          .select(EVENT_TICKET_EVENT_SELECT)
          .eq('order_id', orderId)
          .eq('buyer_id', buyerId)
          .order('seat_index', { ascending: true }),
      ),
    ]);

    if (orderRes.error) {
      return { data: null, error: orderRes.error };
    }

    return {
      data: normalizeTicketOrder(orderRes.data, (ticketsRes.data || []).map(normalizeTicketSeat)),
      error: ticketsRes.error || null,
    };
  },

  /**
   * Resolve a buyer order after checkout using the Stripe session id.
   */
  getBuyerTicketOrderBySession: async (sessionId: string, buyerId: string) => {
    const [ordersRes, ticketsRes] = await Promise.all([
      api.query('event_ticket_orders', (q: any) =>
        q
          .select(EVENT_TICKET_EVENT_SELECT)
          .eq('buyer_id', buyerId)
          .eq('stripe_checkout_session_id', sessionId)
          .limit(1),
      ),
      api.query('event_tickets', (q: any) =>
        q
          .select(EVENT_TICKET_EVENT_SELECT)
          .eq('buyer_id', buyerId)
          .eq('stripe_checkout_session_id', sessionId)
          .order('seat_index', { ascending: true }),
      ),
    ]);

    const grouped = groupTicketSeatsIntoOrders(ticketsRes.data || [], ordersRes.data || []);
    return {
      data: grouped[0] || null,
      error: ordersRes.error || ticketsRes.error || null,
    };
  },

  /**
   * Fetch canonical ticket seats for an event.
   */
  listEventTicketSeats: async (eventId: string) => {
    const result = await api.query('event_tickets', (q: any) =>
      q.select(EVENT_TICKET_EVENT_SELECT).eq('event_id', eventId).order('created_at', {
        ascending: false,
      }),
    );

    return {
      data: (result.data || []).map(normalizeTicketSeat),
      error: result.error || null,
    };
  },

  /**
   * Mark a ticket seat as checked in.
   */
  checkInTicketSeat: async (ticketId: string, checkedInBy: string) => {
    const checkedInAt = new Date().toISOString();
    const { data, error } = await api.supabase
      .from('event_tickets')
      .update({
        check_in_status: 'checked_in',
        checked_in_at: checkedInAt,
        checked_in_by: checkedInBy,
      })
      .eq('id', ticketId)
      .select(EVENT_TICKET_EVENT_SELECT)
      .single();

    return {
      data: data ? normalizeTicketSeat(data) : null,
      error: error || null,
    };
  },

  /**
   * Mint a shareable door check-in link for an event. Authed admin only;
   * membership is enforced inside the event-checkin Edge function. Returns the
   * raw token exactly once (stored only as a hash server-side).
   */
  createCheckinLink: (eventId: string, label?: string) =>
    api.invoke('event-checkin', { action: 'mint', eventId, label }),

  /**
   * List door check-in links for an event (metadata only; raw tokens are never
   * recoverable). Authed admin only.
   */
  listCheckinLinks: (eventId: string) => api.invoke('event-checkin', { action: 'list', eventId }),

  /**
   * Revoke a door check-in link immediately. Authed admin only.
   */
  revokeCheckinLink: (eventId: string, tokenId: string) =>
    api.invoke('event-checkin', { action: 'revoke', eventId, tokenId }),

  /**
   * Resolve a public door token to its event + ticket registry. No login — the
   * token is the credential (used by the /checkin/:token volunteer page).
   */
  resolveCheckinToken: (token: string) => api.invoke('event-checkin', { action: 'resolve', token }),

  /**
   * Check in a ticket by code using a public door token. No login required.
   */
  checkInByToken: (token: string, ticketCode: string) =>
    api.invoke('event-checkin', { action: 'check-in', token, ticketCode }),

  /**
   * Generic updateWhere for event-related tables (event_rsvps, event_tickets).
   */
  updateWhere: (table, filters, data) => api.updateWhere(table, filters, data),

  /** Query event_rsvps with custom builder. */
  queryRsvps: (builder: (q: any) => any) => api.query('event_rsvps', builder),
};
