import React from 'react';
import { AlertCircle, Calendar, Loader2 } from 'lucide-react';

import { ACCENT, FONT, SURFACE, TEXT_MUTED, TEXT_PRIMARY } from './events-subtab/constants';
import EventCard from './events-subtab/EventCard';
import PastEventRow from './events-subtab/PastEventRow';
import { useVolunteerEvents } from './events-subtab/useVolunteerEvents';
import type { EventFormatOptions } from './events-subtab/volunteerEvents';

interface EventsSubtabProps {
  nonprofit?: { id?: string } | null;
  /** Test seam: pin a timezone so rendered dates do not depend on the runner. */
  formatOptions?: EventFormatOptions;
}

const sectionHeadingStyle: React.CSSProperties = {
  fontSize: '0.8rem',
  fontWeight: '700',
  color: '#888',
  textTransform: 'uppercase',
  letterSpacing: '0.08em',
  fontFamily: FONT,
  marginBottom: '1rem',
  marginTop: 0,
};

/**
 * The org's real events, read through the volunteer lens.
 *
 * WHAT THIS USED TO BE. Two empty constants, `UPCOMING_EVENTS` and
 * `PAST_EVENTS`, mapped into cards that read `event.volunteers.signed` and
 * `.needed`; a `nonprofit` prop renamed to `_nonprofit` so the compiler would
 * stop asking why nothing used it; and a "Create Event" button with no
 * `onClick`. It rendered the same thing for every organization, which is to say
 * nothing, and it promised three capabilities that do not exist.
 *
 * WHAT IT IS NOW, AND WHAT IT STILL WILL NOT SAY. It lists the events that
 * belong to this nonprofit, split by date, with the fields those rows really
 * carry. It does NOT show volunteers per event, because nothing links the two:
 * `volunteer_signups` hangs off `volunteer_opportunities`, and
 * `nonprofit_events.current_attendees` counts registrations. The one honest
 * volunteer signal an event carries is the composer's "Volunteer Day" chip
 * (`event_metadata.kind`), which badges a card and never filters the list,
 * since most rows predate the chip.
 *
 * There is no create action here on purpose. Events are created in the Events
 * workspace, which owns that write plus its ticket tiers; a second create path
 * in Volunteers would be a duplicate write surface, not a feature. Shift
 * management and reminders are gone for the same reason the mock counts are:
 * neither exists.
 */
const EventsSubtab = ({ nonprofit, formatOptions }: EventsSubtabProps) => {
  const { upcoming, past, loading, error, isEmpty } = useVolunteerEvents(nonprofit?.id);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '2rem', fontFamily: FONT }}>
      <style>{`@keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }`}</style>

      {/* Header */}
      <div>
        <h3
          style={{
            margin: 0,
            fontSize: '1.15rem',
            fontWeight: '800',
            color: TEXT_PRIMARY,
            fontFamily: FONT,
            letterSpacing: '-0.01em',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
          }}
        >
          <Calendar size={20} color={ACCENT} />
          Events
        </h3>
        <p
          style={{
            margin: 0,
            marginTop: '0.35rem',
            fontSize: '0.85rem',
            color: TEXT_MUTED,
            fontFamily: FONT,
            lineHeight: '1.5',
          }}
        >
          Your organization&rsquo;s events, so you can plan who you need on the day. Events are
          created and edited in the Events workspace.
        </p>
      </div>

      {loading && (
        <div style={{ textAlign: 'center', padding: '3rem', color: '#888', fontFamily: FONT }}>
          <Loader2 size={26} color={ACCENT} style={{ animation: 'spin 1s linear infinite' }} />
          <div style={{ marginTop: '0.75rem', fontSize: '0.9rem', fontWeight: '600' }}>
            Loading events...
          </div>
        </div>
      )}

      {!loading && error && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.6rem',
            padding: '1rem 1.25rem',
            borderRadius: '12px',
            border: '1px solid rgba(220,38,38,0.2)',
            background: 'rgba(220,38,38,0.06)',
            color: '#b91c1c',
            fontFamily: FONT,
            fontSize: '0.85rem',
            fontWeight: '600',
          }}
        >
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {!loading && !error && isEmpty && (
        <div
          style={{
            textAlign: 'center',
            padding: '3.5rem 2rem',
            background: SURFACE,
            borderRadius: '14px',
            border: '1px solid rgba(0,0,0,0.06)',
            fontFamily: FONT,
          }}
        >
          <Calendar size={32} color={ACCENT} />
          <h4
            style={{
              margin: '0.9rem 0 0.4rem',
              fontSize: '1.05rem',
              fontWeight: '800',
              color: TEXT_PRIMARY,
            }}
          >
            No events yet
          </h4>
          <p style={{ margin: 0, fontSize: '0.85rem', color: TEXT_MUTED, lineHeight: '1.6' }}>
            Once your organization schedules an event in the Events workspace, it shows up here with
            its date, place, and registrations.
          </p>
        </div>
      )}

      {/* Upcoming */}
      {!loading && !error && !isEmpty && (
        <div>
          <h4 style={sectionHeadingStyle}>Upcoming</h4>
          {upcoming.length === 0 ? (
            <p style={{ margin: 0, fontSize: '0.85rem', color: TEXT_MUTED, fontFamily: FONT }}>
              Nothing scheduled ahead.
            </p>
          ) : (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
                gap: '1rem',
              }}
            >
              {upcoming.map((event) => (
                <EventCard key={event.id} event={event} formatOptions={formatOptions} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Past */}
      {!loading && !error && past.length > 0 && (
        <div>
          <h4 style={sectionHeadingStyle}>Past</h4>
          <div
            style={{
              background: SURFACE,
              borderRadius: '14px',
              border: '1px solid rgba(0,0,0,0.06)',
              overflow: 'hidden',
            }}
          >
            {past.map((event, idx) => (
              <PastEventRow
                key={event.id}
                event={event}
                isLast={idx === past.length - 1}
                formatOptions={formatOptions}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default EventsSubtab;
