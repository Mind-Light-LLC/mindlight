import React, { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router';
import { CheckCircle2, ShieldCheck, Ticket } from 'lucide-react';
import { eventsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { useProfile } from '@contexts/UserProfileContext';
import { TicketButton, TicketPanel, TicketingShell, ticketingTheme } from '@features/tickets';
import { getEventParkingInfo } from '@lib/eventParking';
import EventDetailsColumn from './event-view/EventDetailsColumn';
import EventTicketingColumn from './event-view/EventTicketingColumn';
import { GuestCheckoutForm, GuestRsvpForm } from './event-view/GuestRsvpForm';
import { TicketTypePicker } from './event-view/TicketTypePicker';
import { useCheckoutSuccessOrder } from './hooks/useCheckoutSuccessOrder';
import { useCanManageEvent } from './useCanManageEvent';

const TICKET_PLATFORM_FEE_PERCENT = 0.025;
const STRIPE_PERCENT = 0.029;
const STRIPE_FLAT = 0.3;

const dispatchToast = (message, type = 'info') => {
  window.dispatchEvent(new CustomEvent('show-toast', { detail: { message, type } }));
};

/** Post-checkout confirmation, shown once an order exists for this viewer. */
const PurchaseConfirmedBanner = ({ order, onViewTickets }) => (
  <TicketPanel style={{ marginBottom: '1rem', border: '1px solid ${T.success}' }}>
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        flexWrap: 'wrap',
      }}
    >
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <CheckCircle2 size={18} color={ticketingTheme.success} />
          <span style={{ color: ticketingTheme.success, fontWeight: 800 }}>
            Ticket purchase confirmed
          </span>
        </div>
        <div style={{ color: ticketingTheme.muted, marginTop: '0.45rem', lineHeight: 1.6 }}>
          Your order is live with {order.tickets.length} QR ticket
          {order.tickets.length > 1 ? 's' : ''}. Open your wallet to view every seat.
        </div>
      </div>
      <TicketButton onClick={onViewTickets}>
        <Ticket size={16} />
        View tickets
      </TicketButton>
    </div>
  </TicketPanel>
);

const EventView = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  const { profile } = useProfile();
  const [event, setEvent] = useState(null);
  const [nonprofit, setNonprofit] = useState(null);
  const [rsvps, setRsvps] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [rsvped, setRsvped] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedTier, setSelectedTier] = useState(null);
  /** Shown in place of the auth modal when a signed-out visitor taps RSVP. */
  const [showGuestRsvp, setShowGuestRsvp] = useState(false);
  /** Shown in place of the auth modal when a signed-out visitor taps buy. */
  const [showGuestCheckout, setShowGuestCheckout] = useState(false);
  /** Admission tiers on offer, and which one the buyer picked. */
  const [ticketTypes, setTicketTypes] = useState([]);
  const [selectedTicketTypeId, setSelectedTicketTypeId] = useState(null);
  const query = useMemo(() => new URLSearchParams(location.search), [location.search]);
  const purchaseOrder = useCheckoutSuccessOrder(query, user?.id);

  useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!id) return;
      setLoading(true);

      const [{ data: eventData, error: eventError }, { data: rsvpData }, { data: typeData }] =
        await Promise.all([
          eventsApi.getWithNonprofit(id),
          eventsApi.listRsvps(id),
          eventsApi.listTicketTypes(id),
        ]);

      if (!mounted) return;

      if (eventError || !eventData) {
        dispatchToast(eventError?.message || 'Event data could not be loaded', 'error');
        setLoading(false);
        return;
      }

      setEvent(eventData);
      setNonprofit(eventData.nonprofits || null);
      setRsvps(rsvpData || []);
      // RLS already filters inactive tiers and unpublished events, so whatever
      // comes back is what this visitor may buy.
      const types = typeData || [];
      setTicketTypes(types);
      // Preselect the cheapest so the panel always shows a real price. Without
      // this the buyer sees fee maths for a ticket they have not chosen.
      if (types.length > 0) {
        const cheapest = [...types].sort((a, b) => Number(a.price) - Number(b.price))[0];
        setSelectedTicketTypeId(cheapest.id);
      }

      if (user?.id) {
        const { data: existingRsvp } = await eventsApi.checkRsvpStatus(eventData.id, user.id);
        if (existingRsvp) {
          setRsvped(true);
        }
      }

      setLoading(false);
    };

    load();

    return () => {
      mounted = false;
    };
  }, [id, user?.id]);

  const donationTiers = event?.event_metadata?.feature_data?.donation_tiers || [];
  const hasFundraiser = event?.event_metadata?.features?.includes('fundraiser');
  const fundraiserGoal = Number(event?.event_metadata?.feature_data?.fundraiser_goal || 0);
  const fundraiserCurrent = rsvps.reduce(
    (sum, rsvp) => sum + Number(rsvp.metadata?.donation_amount || 0),
    0,
  );
  const selectedTicketType = ticketTypes.find((t) => t.id === selectedTicketTypeId) || null;
  // A tier prices the panel when one exists; otherwise the event's flat price.
  // This is display only. `stripe-api` re-resolves the price from the tier id
  // server-side, so a tampered client cannot name its own amount.
  const ticketPrice = selectedTicketType
    ? Number(selectedTicketType.price || 0)
    : Number(event?.ticket_price || 0);
  const quantityOptions = [1, 2, 3, 4, 5, 6];
  const grossAmount = ticketPrice * quantity;
  const estimatedPlatformFee = grossAmount * TICKET_PLATFORM_FEE_PERCENT;
  const estimatedStripeFee = grossAmount * STRIPE_PERCENT + STRIPE_FLAT;
  const estimatedSellerPayout = Math.max(
    0,
    grossAmount - estimatedPlatformFee - estimatedStripeFee,
  );
  const committedAttendees =
    event?.event_type === 'paid' ? Number(event?.current_attendees || 0) : rsvps.length;
  const spotsLeft = event?.max_capacity
    ? Math.max(event.max_capacity - committedAttendees, 0)
    : null;
  const hostCanCheckIn = useCanManageEvent(event);

  const parkingInfo = useMemo(
    () => (event ? getEventParkingInfo(event) : { text: '', pin: null }),
    [event],
  );

  const heroImage =
    event?.header_image_url ||
    event?.image_url ||
    nonprofit?.hero_image_url ||
    'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1600';

  const handleAuthRequired = () => {
    window.dispatchEvent(new Event('open-auth-modal'));
  };

  /**
   * RSVP as a signed-in supporter.
   *
   * A guest with no account takes `handleGuestRsvp` instead. This no longer
   * throws up the auth modal: an invitation forwarded to somebody's phone is
   * the common case, and forced signup was where that funnel ended.
   */
  const handleRsvp = async () => {
    if (!user) {
      setShowGuestRsvp(true);
      return;
    }

    setSubmitting(true);
    try {
      const metadata =
        event.event_type === 'donation_suggested' && selectedTier
          ? { donation_amount: selectedTier.amount }
          : {};
      const { error } = await eventsApi.rsvp(event.id, user.id, metadata);
      if (error) throw error;

      setRsvped(true);
      dispatchToast('RSVP confirmed. We’ll see you there.', 'success');
      const { data } = await eventsApi.listRsvps(event.id);
      setRsvps(data || []);
    } catch (error) {
      dispatchToast(error.message || 'Could not save your RSVP.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * RSVP without an account, through the `rsvp_as_guest` function.
   *
   * The function is idempotent per email, so a repeat submission confirms
   * rather than errors. Its rejections carry a human-readable message ("This
   * event is full", "Registration for this event has closed"), so they are
   * surfaced as-is instead of being flattened to a generic failure.
   */
  const handleGuestRsvp = async ({ email, name, phone }) => {
    setSubmitting(true);
    try {
      const { error } = await eventsApi.rsvpAsGuest(event.id, { email, name, phone });
      if (error) throw error;

      setRsvped(true);
      setShowGuestRsvp(false);
      dispatchToast('RSVP confirmed. We’ll see you there.', 'success');
      const { data } = await eventsApi.listRsvps(event.id);
      setRsvps(data || []);
    } catch (error) {
      dispatchToast(error.message || 'Could not save your RSVP.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * Start checkout.
   *
   * A signed-out visitor gets the guest form rather than the auth modal. That
   * wall was only ever client-side: `ticket-checkout` takes no `req` and calls
   * no auth guard, exactly like `donation-checkout`, so an unauthenticated
   * checkout was already reachable. Opening it here widens nothing; it stops
   * the UI pretending a gate exists that the server never had.
   */
  const handlePurchase = async (guest = null) => {
    if (!user && !guest) {
      setShowGuestCheckout(true);
      return;
    }

    const buyer = guest
      ? { email: guest.email, name: guest.name, profileId: null }
      : {
          email: user.email,
          name: profile?.full_name || user.user_metadata?.full_name || '',
          profileId: user.id,
        };

    setSubmitting(true);
    try {
      const { data, error } = await eventsApi.createTicketCheckout({
        eventId: event.id,
        nonprofitId: event.nonprofit_id,
        // The id only. The server looks up what it costs.
        ticketTypeId: selectedTicketTypeId || null,
        quantity,
        buyerEmail: buyer.email,
        buyerProfileId: buyer.profileId,
        buyerName: buyer.name,
        attendeeName: buyer.name,
        attendeeEmail: buyer.email,
        returnUrl: window.location.origin,
      });

      if (error) throw error;
      if (!data?.url) throw new Error('Checkout URL could not be created.');

      window.location.href = data.url;
    } catch (error) {
      dispatchToast(error.message || 'Ticket checkout could not start.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <TicketingShell
        eyebrow="Event"
        title="Loading event"
        subtitle="Preparing the premium ticketing view."
        onBack={() => navigate(-1)}
      >
        <TicketPanel>
          <div style={{ color: ticketingTheme.muted }}>Loading event experience...</div>
        </TicketPanel>
      </TicketingShell>
    );
  }

  if (!event) {
    return (
      <TicketingShell
        eyebrow="Event"
        title="Event unavailable"
        subtitle="This event could not be loaded."
        onBack={() => navigate(-1)}
      >
        <TicketPanel>
          <div style={{ color: ticketingTheme.danger }}>Event data could not be retrieved.</div>
        </TicketPanel>
      </TicketingShell>
    );
  }

  return (
    <TicketingShell
      eyebrow="Public Event"
      title={event.title}
      subtitle={
        event.description ||
        `Join ${nonprofit?.name || 'this organization'} for a premium event experience with secure QR ticketing and host-side check-in.`
      }
      onBack={() => navigate(-1)}
      actions={
        hostCanCheckIn ? (
          <TicketButton variant="secondary" onClick={() => navigate(`/event/${event.id}/check-in`)}>
            <ShieldCheck size={16} />
            Host check-in
          </TicketButton>
        ) : null
      }
    >
      {purchaseOrder ? (
        <PurchaseConfirmedBanner
          order={purchaseOrder}
          onViewTickets={() => navigate(`/tickets/${purchaseOrder.id}`)}
        />
      ) : null}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(300px, 0.95fr) minmax(340px, 1.05fr)',
          gap: '1rem',
          alignItems: 'start',
        }}
      >
        <EventDetailsColumn
          event={event}
          nonprofit={nonprofit}
          heroImage={heroImage}
          spotsLeft={spotsLeft}
          committedAttendees={committedAttendees}
          hasFundraiser={hasFundraiser}
          fundraiserCurrent={fundraiserCurrent}
          fundraiserGoal={fundraiserGoal}
          parkingInfo={parkingInfo}
        />

        <EventTicketingColumn
          event={event}
          user={user}
          ticketPrice={ticketPrice}
          committedAttendees={committedAttendees}
          quantity={quantity}
          setQuantity={setQuantity}
          quantityOptions={quantityOptions}
          grossAmount={grossAmount}
          estimatedPlatformFee={estimatedPlatformFee}
          estimatedStripeFee={estimatedStripeFee}
          estimatedSellerPayout={estimatedSellerPayout}
          submitting={submitting}
          rsvped={rsvped}
          donationTiers={donationTiers}
          selectedTier={selectedTier}
          setSelectedTier={setSelectedTier}
          handlePurchase={handlePurchase}
          handleRsvp={handleRsvp}
          ticketTypeSlot={
            ticketTypes.length > 0 ? (
              <TicketTypePicker
                ticketTypes={ticketTypes}
                selectedId={selectedTicketTypeId}
                onSelect={setSelectedTicketTypeId}
                org={nonprofit}
              />
            ) : null
          }
          guestCheckoutSlot={
            showGuestCheckout && !user ? (
              <GuestCheckoutForm
                onSubmit={(guest) => handlePurchase(guest)}
                onCancel={() => setShowGuestCheckout(false)}
                submitting={submitting}
                onSignIn={handleAuthRequired}
              />
            ) : null
          }
          guestRsvpSlot={
            showGuestRsvp && !user && !rsvped ? (
              <GuestRsvpForm
                onSubmit={handleGuestRsvp}
                onCancel={() => setShowGuestRsvp(false)}
                submitting={submitting}
                onSignIn={handleAuthRequired}
              />
            ) : null
          }
        />
      </div>
    </TicketingShell>
  );
};

export default EventView;
