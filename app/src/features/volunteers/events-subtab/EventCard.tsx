import React from 'react';
import { Calendar, MapPin, Users } from 'lucide-react';

import { ACCENT, FONT, SURFACE, TEXT_MUTED, TEXT_PRIMARY } from './constants';
import ProgressBar from './ProgressBar';
import {
  describeEventPlace,
  formatEventDay,
  formatEventTime,
  isVolunteerDay,
  registrationOf,
  type EventFormatOptions,
  type VolunteerEventRecord,
} from './volunteerEvents';

interface EventCardProps {
  event: VolunteerEventRecord;
  /** Test seam: pin a timezone so a rendered date does not depend on the runner. */
  formatOptions?: EventFormatOptions;
}

/**
 * One upcoming event, as the record actually holds it.
 *
 * The card previously read `event.volunteers.signed` / `.needed` off a mock
 * constant. Neither is a column. What the row does carry is REGISTRATION, so
 * that is what is drawn, under that word, and the progress bar appears only
 * when the organizer set a real `max_capacity` to divide by.
 */
const EventCard = ({ event, formatOptions }: EventCardProps) => {
  const day = formatEventDay(event.event_date, formatOptions);
  const time = formatEventTime(event, formatOptions);
  const place = describeEventPlace(event);
  const { registered, capacity } = registrationOf(event);
  const volunteerDay = isVolunteerDay(event);

  return (
    <div
      style={{
        background: SURFACE,
        borderRadius: '14px',
        border: '1px solid rgba(0,0,0,0.06)',
        padding: '1.5rem',
        fontFamily: FONT,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.9rem',
      }}
    >
      {/* Title, plus the composer's kind chip when the organizer picked one */}
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.6rem' }}>
        <h4
          style={{
            margin: 0,
            flex: 1,
            fontSize: '1rem',
            fontWeight: '800',
            color: TEXT_PRIMARY,
            fontFamily: FONT,
          }}
        >
          {event.title?.trim() || 'Untitled event'}
        </h4>
        {volunteerDay && (
          <span
            style={{
              fontSize: '0.65rem',
              fontWeight: '700',
              color: ACCENT,
              background: 'rgba(124,58,237,0.1)',
              padding: '0.2rem 0.55rem',
              borderRadius: '20px',
              fontFamily: FONT,
              textTransform: 'uppercase',
              whiteSpace: 'nowrap',
            }}
          >
            Volunteer Day
          </span>
        )}
      </div>

      {/* When and where */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
        {day && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8rem',
              color: TEXT_MUTED,
            }}
          >
            <Calendar size={14} color={ACCENT} />
            <span style={{ fontFamily: FONT, fontWeight: '600' }}>{day}</span>
            {time && (
              <>
                <span style={{ color: '#999' }}>•</span>
                <span style={{ fontFamily: FONT }}>{time}</span>
              </>
            )}
          </div>
        )}
        {place && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              fontSize: '0.8rem',
              color: '#888',
            }}
          >
            <MapPin size={14} color="#888" />
            <span style={{ fontFamily: FONT }}>{place}</span>
          </div>
        )}
      </div>

      {/* Registration. A bar needs a real denominator; otherwise say the count. */}
      <div>
        <div
          style={{
            fontSize: '0.75rem',
            fontWeight: '700',
            color: '#888',
            fontFamily: FONT,
            textTransform: 'uppercase',
            letterSpacing: '0.05em',
            marginBottom: '0.4rem',
          }}
        >
          Registered
        </div>
        {capacity === null ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
              fontSize: '0.8rem',
              fontWeight: '700',
              color: TEXT_PRIMARY,
              fontFamily: FONT,
            }}
          >
            <Users size={14} color={ACCENT} />
            {registered === 1 ? '1 person' : `${registered} people`}
            <span style={{ fontWeight: '600', color: '#999' }}>(no capacity set)</span>
          </div>
        ) : (
          <ProgressBar filled={registered} total={capacity} />
        )}
      </div>
    </div>
  );
};

export default EventCard;
