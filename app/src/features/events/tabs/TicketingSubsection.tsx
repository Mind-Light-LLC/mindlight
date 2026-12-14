import React, { useState, useMemo } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Calendar, Eye, Plus } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { EmptyState } from '@components/ui/EmptyState';
import EventSelectorCard from './components/EventSelectorCard';
import EventTicketDetail from './components/EventTicketDetail';
import { formatDate, formatTime } from './components/ticket-helpers';
import boardStyles from './components/eventBoard.module.css';
import { EVENT_WORKSPACE_TOKENS as T, eventsGlass, EVENTS_ACCENT } from '../theme/workspaceTokens';

function TicketingBoardSection({ activeEvent, activeTickets, activeRsvps, activeRevenue }) {
  const completedTickets = activeTickets.filter((t) => t.payment_status === 'completed');
  const compTickets = activeTickets.filter((t) => Boolean(t.is_comp));
  const checkedInTickets = activeTickets.filter((t) => t.check_in_status === 'checked_in');
  const soldUnits =
    activeEvent.event_type === 'free'
      ? activeRsvps.length
      : completedTickets.reduce((sum, t) => sum + (t.quantity || 1), 0);
  const capacity = activeEvent.max_capacity ?? null;
  const capacityPct = capacity ? Math.round((soldUnits / capacity) * 100) : null;
  const unitPrice = Math.max(0, Math.round(parseFloat(String(activeEvent.ticket_price || 0)) || 0));
  const venueLabel =
    typeof activeEvent.location === 'string'
      ? activeEvent.location
      : activeEvent.location?.name || activeEvent.venue_name || '';
  const publicPath = `/event/${activeEvent.id}`;
  const metrics = [
    {
      label: 'SOLD',
      val: capacity ? `${soldUnits} of ${capacity}` : String(soldUnits),
      sub: capacityPct !== null ? `${capacityPct} percent` : `${completedTickets.length} paid`,
    },
    {
      label: 'RAISED',
      val: `$${activeRevenue.toLocaleString()}`,
      sub:
        activeEvent.event_type === 'free'
          ? 'Free admission'
          : `$${unitPrice} each, ${compTickets.length} comped`,
    },
    {
      label: 'CHECKED IN',
      val: String(checkedInTickets.length),
      sub: `${activeRsvps.length} RSVPs recorded`,
    },
  ];

  return (
    <div className={boardStyles.boardGrid}>
      <section aria-label="Tickets" className={boardStyles.boardCard}>
        <div className={boardStyles.boardHeader}>
          <span className={boardStyles.eyebrow}>{activeEvent.title} · TICKETS</span>
          <span className={boardStyles.metaText}>
            {formatDate(activeEvent.event_date)} · {formatTime(activeEvent.event_date)}
            {venueLabel ? `, ${venueLabel}` : ''}
          </span>
        </div>
        <div className={boardStyles.metricsRow}>
          {metrics.map((m) => (
            <div key={m.label} className={boardStyles.metricBox}>
              <div className={boardStyles.eyebrow}>{m.label}</div>
              <div className={boardStyles.metricValue}>{m.val}</div>
              <div className={boardStyles.metricSub}>{m.sub}</div>
            </div>
          ))}
        </div>
        <div className={boardStyles.stackList}>
          <div className={boardStyles.rowBox}>
            <div>
              <div className={boardStyles.rowTitle}>
                {activeEvent.event_type === 'free'
                  ? 'General RSVP, Free'
                  : `General, $${unitPrice}`}
              </div>
              <div className={boardStyles.rowSub}>
                Event date {formatDate(activeEvent.event_date)}
              </div>
            </div>
            <span className={boardStyles.serifStat}>
              {capacity ? `${soldUnits} of ${capacity} sold` : `${soldUnits} sold`}
            </span>
          </div>
          <div className={boardStyles.rowBox}>
            <div>
              <div className={boardStyles.rowTitle}>Comp</div>
              <div className={boardStyles.rowSub}>Comped tickets on this event</div>
            </div>
            <span className={boardStyles.serifStat}>{compTickets.length} issued</span>
          </div>
        </div>
      </section>

      <section aria-label="Ticket page" className={boardStyles.boardCard}>
        <div className={boardStyles.boardHeader}>
          <span className={boardStyles.eyebrow}>THE PUBLIC PAGE</span>
          <span className={boardStyles.metaText}>donor side</span>
        </div>
        <div className={boardStyles.rowBox}>
          <div>
            <div className={boardStyles.rowTitle}>mindlight.studio{publicPath}</div>
            <div className={boardStyles.rowSub}>
              Reads your logo and mission from Organization. Apple Pay and card.
            </div>
          </div>
          <a href={publicPath} className={boardStyles.pillBtn}>
            Preview
          </a>
        </div>
        <div className={boardStyles.metricBox}>
          <div className={boardStyles.rowTitle}>Receipts</div>
          <div className={boardStyles.metricSub}>
            Completed ticket totals are counted above. This screen does not list receipts or send a
            follow-up.
          </div>
        </div>
      </section>
    </div>
  );
}

export const TicketingSubsection = ({ events, tickets, rsvps, onGoToOverview }) => {
  const [selectedEventId, setSelectedEventId] = useState(null);

  // Sort events: upcoming first (by date asc), then past (by date desc).
  // Declared, not sortable (D1.4c): this is the complete run of events, nothing
  // hidden, in a selector whose order IS the point (the next event first, the
  // most recent past one after). Single-column selector cards carry no columns,
  // so there is no header to sort by.
  const sortedEvents = useMemo(() => {
    const now = new Date();
    const upcoming = events
      .filter((e) => new Date(e.event_date) >= now)
      .sort((a, b) => Number(new Date(a.event_date)) - Number(new Date(b.event_date)));
    const past = events
      .filter((e) => new Date(e.event_date) < now)
      .sort((a, b) => Number(new Date(b.event_date)) - Number(new Date(a.event_date)));
    return [...upcoming, ...past];
  }, [events]);

  // Auto-select first event if none selected
  const activeEventId = selectedEventId || sortedEvents[0]?.id;
  const activeEvent = sortedEvents.find((e) => e.id === activeEventId);

  // Get per-event ticket/rsvp data
  const getEventTickets = (eventId) => tickets?.filter((t) => t.event_id === eventId) || [];
  const getEventRsvps = (eventId) => rsvps?.filter((r) => r.event_id === eventId) || [];
  const getEventRevenue = (eventId) =>
    getEventTickets(eventId).reduce((sum, t) => sum + (parseFloat(t.total_charged) || 0), 0);

  if (sortedEvents.length === 0) {
    return (
      <EmptyState
        icon={Calendar}
        surface="light"
        accent={EVENTS_ACCENT}
        title="No Events Yet"
        description="Create an event first, then manage ticketing, RSVPs, and check-ins from here."
        primaryAction={{
          label: 'Create an Event',
          onClick: () => onGoToOverview?.(),
          icon: Plus,
        }}
      />
    );
  }

  return (
    <div>
      {activeEvent && (
        <TicketingBoardSection
          activeEvent={activeEvent}
          activeTickets={getEventTickets(activeEvent.id)}
          activeRsvps={getEventRsvps(activeEvent.id)}
          activeRevenue={getEventRevenue(activeEvent.id)}
        />
      )}

      {/* Event-Based Layout: Sidebar + Detail */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '320px 1fr',
          gap: '1.25rem',
          alignItems: 'flex-start',
        }}
      >
        {/* Event List Sidebar */}
        <div>
          <div
            style={{
              fontSize: typography.xs,
              fontWeight: typography.extrabold,
              color: T.muted,
              textTransform: 'uppercase',
              letterSpacing: typography.wide,
              marginBottom: '0.75rem',
              paddingLeft: '0.25rem',
            }}
          >
            Select Event ({sortedEvents.length})
          </div>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.5rem',
              maxHeight: '600px',
              overflowY: 'auto',
              paddingRight: '0.25rem',
            }}
          >
            {sortedEvents.map((event) => (
              <EventSelectorCard
                key={event.id}
                event={event}
                isSelected={event.id === activeEventId}
                onClick={() => setSelectedEventId(event.id)}
                ticketCount={getEventTickets(event.id).length}
                rsvpCount={getEventRsvps(event.id).length}
                revenue={getEventRevenue(event.id)}
              />
            ))}
          </div>
        </div>

        {/* Event Detail Panel */}
        <AnimatePresence mode="wait">
          {activeEvent ? (
            <div key={activeEvent.id} style={{ display: 'grid', gap: '1.25rem' }}>
              <EventTicketDetail
                event={activeEvent}
                eventTickets={getEventTickets(activeEvent.id)}
                eventRsvps={getEventRsvps(activeEvent.id)}
              />
            </div>
          ) : (
            <div
              style={{
                ...eventsGlass('surface'),
                border: `1px dashed ${T.borderSubtle}`,
                borderRadius: radius['3xl'],
                padding: '4rem 2rem',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '1rem',
              }}
            >
              <Eye size={32} color={T.faint} />
              <p style={{ fontSize: typography.md, color: T.muted }}>
                Select an event to view its ticketing details
              </p>
            </div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
