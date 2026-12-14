/**
 * The event DETAIL view: one event's sales, attendees, public link and assets.
 *
 * Moved here from `src/components/dashboard/EventManager.tsx` on 2026-08-25,
 * and the move is the fix rather than tidying. Every design-gate workspace root
 * is `src/features/<name>`, so this file — the thing a user actually sees when
 * they open an event — sat outside every gate the product has. The gate
 * reported `events: 0` while this view painted `#fff` cards and `#1a1a1a`
 * headings on the evening ground, where near-black ink measures 1.08:1. The
 * list half of the workspace was themed months ago; the detail half was never
 * looked at because nothing was looking.
 *
 * It is now inside the workspace it belongs to, reads
 * `EVENT_WORKSPACE_TOKENS`, and uses the shared `StatTile` rather than the
 * local `StatBox` that painted an opaque white ground.
 */
import React from 'react';
// eslint-disable-next-line no-unused-vars
import { motion } from 'framer-motion';
import { FaArrowLeft, FaExternalLinkAlt } from 'react-icons/fa';
import { BarChart3, Users, Ticket, HandCoins } from 'lucide-react';
import { eventsApi } from '@api';
import { useToast } from '@components/ui/Toast';
import { StatTile, StatTileGrid } from '@components/ui';
import { useWorkspaceData } from '@contexts/WorkspaceDataContext';
import { typography } from '@styles/tokens';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';
import { AttendeeRow, ActionButton } from './components/EventManagerControls';
import type { EventManagerProps } from './components/EventManagerComponents.types';
import {
  FundraiserProgress,
  ActiveRaffles,
  PublicEventLink,
  EventAssets,
} from './components/EventManagerPanels';

// eslint-disable-next-line max-lines-per-function
export const EventManager = ({
  selectedEventId,
  setSelectedEventId,
  events,
  tickets,
  rsvps,
  donations,
  handleEventPhotoUpload,
  navigate,
}: EventManagerProps) => {
  // The receipt door (DR-007). Until 2026-09-02 this view took `showToast` as
  // a prop that no parent supplied: the registry's shellProps never carried it
  // and EventsView reads its own from context, so a raffle draw or a check-in
  // called `undefined` and threw.
  const toast = useToast();
  // The refetch, from the same context the rows come from. Until 2026-09-03
  // this view took `fetchRSVPs` and `fetchTickets` as props that no parent
  // supplied either (the shell bag carries neither and EventsView had nothing
  // to forward), so a check-in updated the row, called `undefined`, and threw
  // before the receipt. The list then showed the old status until a reload.
  const { refresh } = useWorkspaceData();
  if (!selectedEventId) return null;

  const event = events.find((e) => e.id === selectedEventId);
  /**
   * An id that resolves to no row is a FAILED READ, not an empty event, and
   * until 2026-08-25 this view could not tell the difference. It rendered the
   * whole page anyway: a blank title, "$0.00" in all four stat tiles, and "No
   * attendees registered yet" under them. That is the honesty defect the design
   * gate's `states` rule names, and it reads to a director as "nobody came"
   * when the truth is the workspace payload did not arrive.
   *
   * `WorkspaceDataContext` carries no error channel, so this cannot distinguish
   * a network failure from a stale id. It does not need to: both mean "we do
   * not have this event", and saying so is honest where rendering zeros is not.
   */
  const error = event ? null : 'We could not load this event.';
  const eventTickets = tickets.filter((t) => t.event_id === selectedEventId);
  const eventRsvps = rsvps.filter((r) => r.event_id === selectedEventId);

  const grossSales = eventTickets
    .filter((t) => t.payment_status === 'completed')
    .reduce((acc, t) => acc + parseFloat(String(t.total_charged)), 0);
  const platformFees = grossSales * 0.02;
  const netPayout = grossSales - platformFees;
  const totalEnrolled =
    eventRsvps.length + eventTickets.filter((t) => t.payment_status === 'completed').length;

  // Extended Metadata Tools
  const meta = event?.event_metadata || {};
  const hasFundraiser = meta.features?.includes('fundraiser');
  const hasRaffle = meta.features?.includes('raffle');
  const fundraiserGoal = parseFloat(String(meta.feature_data?.fundraiser_goal || 0));
  const raffleItems = meta.feature_data?.raffle_items || [];

  const drawRaffleWinner = (item) => {
    const participants = [
      ...eventRsvps.map((r) => r.profiles?.full_name || 'Guest'),
      ...eventTickets.map((t) => t.attendee_name || 'Ticket Holder'),
    ];
    if (participants.length === 0) {
      toast.error('No participants to draw from!');
      return;
    }
    const winner = participants[Math.floor(Math.random() * participants.length)];
    toast.success(`🎉 Winner for ${item.name}: ${winner}!`);
  };

  const handleCheckIn = async (
    type: 'RSVP' | 'TICKET',
    recordId: string,
    currentStatus: string,
  ) => {
    const table = type === 'RSVP' ? 'event_rsvps' : 'event_tickets';
    const field = type === 'RSVP' ? 'status' : 'check_in_status';
    const newStatus =
      currentStatus === 'checked_in'
        ? type === 'RSVP'
          ? 'committed'
          : 'not_checked_in'
        : 'checked_in';

    const { error: updateError } = await eventsApi.updateWhere(
      table,
      { id: recordId },
      { [field]: newStatus },
    );
    // Every write leaves a receipt (DASHBOARD_CONTRACT C4): success and
    // failure both go through the one door. Until 2026-09-03 a failed update
    // was silent.
    if (updateError) {
      toast.error('Could not update check-in. Please try again.');
      return;
    }
    // Background, so the list re-reads the row without blanking the workspace.
    refresh({ background: true });
    toast.success(`Guest ${newStatus === 'checked_in' ? 'checked in' : 'check-in removed'}`);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return '';
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  };

  if (error) {
    return (
      <div>
        <button
          onClick={() => setSelectedEventId(null)}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            background: 'none',
            border: 'none',
            color: T.muted,
            fontSize: typography.sm,
            fontWeight: '600',
            cursor: 'pointer',
            padding: '0.4rem 0',
            marginBottom: '1rem',
            fontFamily: '"Manrope", sans-serif',
          }}
        >
          <FaArrowLeft size={12} /> Back to Events
        </button>
        <div
          role="alert"
          style={{
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            padding: '3rem',
            borderRadius: '16px',
            textAlign: 'center',
          }}
        >
          <p style={{ fontSize: typography.base, color: T.ink, margin: '0 0 0.35rem' }}>{error}</p>
          <p style={{ fontSize: typography.sm, color: T.muted, margin: 0 }}>
            It may have been deleted, or the workspace data did not finish loading. Go back and try
            again.
          </p>
        </div>
      </div>
    );
  }

  return (
    <motion.div
      key={selectedEventId}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
    >
      {/* Header */}
      <div style={{ marginBottom: '2rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '1.5rem',
          }}
        >
          <div>
            <button
              onClick={() => setSelectedEventId(null)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: 'none',
                border: 'none',
                color: T.muted,
                fontSize: typography.sm,
                fontWeight: '600',
                cursor: 'pointer',
                padding: '0.4rem 0',
                marginBottom: '0.75rem',
                fontFamily: '"Manrope", sans-serif',
              }}
            >
              <FaArrowLeft size={12} /> Back to Events
            </button>
            <h2
              style={{
                fontSize: typography['4xl'],
                fontWeight: '800',
                color: T.ink,
                margin: 0,
                fontFamily: '"Manrope", sans-serif',
                letterSpacing: '-0.02em',
                lineHeight: 1.2,
              }}
            >
              {event?.title}
            </h2>
            {event?.event_date && (
              <p
                style={{
                  fontSize: typography.base,
                  color: T.muted,
                  margin: '0.35rem 0 0',
                  fontWeight: '500',
                }}
              >
                {formatDate(event.event_date)}
                {event?.location && <span> · {event.location}</span>}
              </p>
            )}
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexShrink: 0 }}>
            <ActionButton
              label="Show on Map"
              onClick={() => navigate(`/map?mode=events&id=${selectedEventId}`)}
              variant="gold"
            />
            <ActionButton
              label="View Public Page"
              icon={<FaExternalLinkAlt size={10} />}
              onClick={() => window.open(`/event/${selectedEventId}`, '_blank')}
            />
          </div>
        </div>
      </div>

      {/*
        Stats. These were four `StatBox` tiles painting an opaque `#fff` ground
        with four unrelated hues (gold, blue, purple, green) that encoded
        nothing: every event shows the same four, so the colour never
        distinguished anything. `StatTile` is the promoted metric primitive and
        its own header records that five of the seven tiles it replaced painted
        white in dark mode. The tiles carry NO accent: the workspace restraint
        rule (theme/workspaceTokens.ts) reserves it for wayfinding, the primary
        action, and the date, and a stat icon is none of those. StatTile falls
        back to the muted ink token, which flips with the scene.
      */}
      <div style={{ marginBottom: '2rem' }}>
        <StatTileGrid aria-label="Event performance">
          <StatTile
            icon={BarChart3}
            label="Total Sales"
            value={`$${(grossSales + donations.filter((d) => d.event_id === selectedEventId).reduce((a, b) => a + (b.amount || 0), 0)).toFixed(2)}`}
          />
          <StatTile icon={Users} label="Enrolled" value={totalEnrolled} />
          <StatTile
            icon={Ticket}
            label="Event Type"
            value={
              event?.event_type
                ? event.event_type.charAt(0).toUpperCase() +
                  event.event_type.slice(1).replace('_', ' ')
                : 'Free'
            }
          />
          <StatTile icon={HandCoins} label="Net Revenue" value={`$${netPayout.toFixed(2)}`} />
        </StatTileGrid>
      </div>

      {/* Fundraiser & Raffle */}
      {(hasFundraiser || hasRaffle) && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: hasFundraiser && hasRaffle ? '1fr 1fr' : '1fr',
            gap: '1rem',
            marginBottom: '2rem',
          }}
        >
          {hasFundraiser && (
            <FundraiserProgress grossSales={grossSales} fundraiserGoal={fundraiserGoal} />
          )}
          {hasRaffle && (
            <ActiveRaffles raffleItems={raffleItems} drawRaffleWinner={drawRaffleWinner} />
          )}
        </div>
      )}

      {/* Attendees + Sidebar. Two columns always: the workspace is designed
          for 768px and up (the phone side is the donor app), and the
          `isMobile` prop this once read was never supplied by any parent, so
          the one-column branch was dead. */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1.6fr 1fr',
          gap: '1.5rem',
        }}
      >
        {/* Attendee List */}
        <div>
          <h3
            style={{
              fontSize: typography.sm,
              fontWeight: '700',
              color: T.muted,
              letterSpacing: '0.05em',
              textTransform: 'uppercase',
              marginBottom: '1rem',
            }}
          >
            Attendees ({totalEnrolled})
          </h3>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              maxHeight: '480px',
              overflowY: 'auto',
              scrollbarWidth: 'none',
            }}
          >
            {totalEnrolled === 0 ? (
              <div
                style={{
                  background: T.card,
                  border: `1px solid ${T.borderSubtle}`,
                  padding: '3rem',
                  borderRadius: '16px',
                  textAlign: 'center',
                }}
              >
                <p style={{ fontSize: typography.base, color: T.faint, margin: 0 }}>
                  No attendees registered yet.
                </p>
              </div>
            ) : (
              <>
                {eventRsvps.map((p) => (
                  <AttendeeRow
                    key={p.id}
                    name={p.profiles?.full_name || 'Guest'}
                    subtitle="Free RSVP"
                    avatar={p.profiles?.avatar_url}
                    isCheckedIn={p.status === 'checked_in'}
                    onCheckIn={() => handleCheckIn('RSVP', p.id, p.status)}
                  />
                ))}
                {eventTickets.map((p) => (
                  <AttendeeRow
                    key={p.id}
                    name={p.attendee_name || 'Ticket Holder'}
                    subtitle={`Paid · $${p.total_charged}`}
                    subtitleColor={T.gold}
                    isCheckedIn={p.check_in_status === 'checked_in'}
                    onCheckIn={() => handleCheckIn('TICKET', p.id, p.check_in_status)}
                  />
                ))}
              </>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <PublicEventLink selectedEventId={selectedEventId} />
          <EventAssets
            event={event}
            selectedEventId={selectedEventId}
            handleEventPhotoUpload={handleEventPhotoUpload}
          />
        </div>
      </div>
    </motion.div>
  );
};
