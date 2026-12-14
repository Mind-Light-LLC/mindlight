import React from 'react';
import { CheckCircle2 } from 'lucide-react';

import { FONT, TEXT_PRIMARY } from './constants';
import {
  formatEventDay,
  registrationOf,
  type EventFormatOptions,
  type VolunteerEventRecord,
} from './volunteerEvents';

interface PastEventRowProps {
  event: VolunteerEventRecord;
  isLast: boolean;
  formatOptions?: EventFormatOptions;
}

/**
 * One event that already happened.
 *
 * The old version of this row claimed "N hours logged" per event.
 * `volunteer_hours` has no `event_id`, so hours have never been attributable to
 * an event and that number was drawn from a mock. What is left is what the row
 * really holds: the title, the date, and the registration count.
 */
const PastEventRow = ({ event, isLast, formatOptions }: PastEventRowProps) => {
  const day = formatEventDay(event.event_date, formatOptions);
  const { registered } = registrationOf(event);

  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '1rem',
        padding: '1rem 1.5rem',
        borderBottom: isLast ? 'none' : '1px solid rgba(0,0,0,0.04)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
        <CheckCircle2 size={18} color="var(--ml-color-success, #10b981)" />
        <div>
          <div
            style={{
              fontSize: '0.9rem',
              fontWeight: '700',
              color: TEXT_PRIMARY,
              fontFamily: FONT,
            }}
          >
            {event.title?.trim() || 'Untitled event'}
          </div>
          {day && (
            <div
              style={{ fontSize: '0.75rem', color: '#888', fontFamily: FONT, marginTop: '0.1rem' }}
            >
              {day}
            </div>
          )}
        </div>
      </div>
      <div
        style={{
          fontSize: '0.8rem',
          fontWeight: '700',
          color: TEXT_PRIMARY,
          fontFamily: FONT,
          whiteSpace: 'nowrap',
        }}
      >
        {registered === 1 ? '1 registered' : `${registered} registered`}
      </div>
    </div>
  );
};

export default PastEventRow;
