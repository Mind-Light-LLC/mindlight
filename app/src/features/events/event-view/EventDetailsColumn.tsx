import React from 'react';
import { CalendarDays, Car, Globe, HeartHandshake, MapPin, Sparkles, Users } from 'lucide-react';
import {
  TicketPanel,
  StatusPill,
  formatCurrency,
  formatEventDateTime,
  ticketingTheme,
} from '@features/tickets';
import { buildGoogleMapsSearchUrl } from '@lib/eventParking';
import { EVENT_WORKSPACE_TOKENS as T } from '../theme/workspaceTokens';

interface EventDetailsColumnProps {
  event: any;
  nonprofit: any;
  heroImage: string;
  spotsLeft: number | null;
  committedAttendees: number;
  hasFundraiser: boolean;
  fundraiserCurrent: number;
  fundraiserGoal: number;
  parkingInfo: { text: string; pin: { lat: number; lng: number } | null };
}

const EventDetailsColumn = ({
  event,
  nonprofit,
  heroImage,
  spotsLeft,
  committedAttendees,
  hasFundraiser,
  fundraiserCurrent,
  fundraiserGoal,
  parkingInfo,
}: EventDetailsColumnProps) => {
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <TicketPanel style={{ padding: 0, overflow: 'hidden' }}>
        <div
          style={{
            aspectRatio: '4 / 5',
            backgroundImage: `linear-gradient(180deg, ${T.borderSubtle}, ${T.scrim}), url(${heroImage})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            padding: '1.5rem',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', gap: '0.55rem', flexWrap: 'wrap' }}>
            <StatusPill tone="gold">
              {event.event_type === 'paid' ? 'Paid ticketing' : 'Registration'}
            </StatusPill>
            <StatusPill tone="default">{nonprofit?.name || 'Mind Light event'}</StatusPill>
          </div>

          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.55rem',
                color: ticketingTheme.muted,
                marginBottom: '0.55rem',
              }}
            >
              <Sparkles size={15} color={ticketingTheme.gold} />
              Premium event page
            </div>
            <div style={{ fontSize: '2rem', fontWeight: 900, lineHeight: 0.98 }}>{event.title}</div>
          </div>
        </div>
      </TicketPanel>

      <TicketPanel>
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <CalendarDays size={16} color={ticketingTheme.gold} />
            <span>{formatEventDateTime(event.event_date)}</span>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {event.is_virtual ? (
              <Globe size={16} color={ticketingTheme.gold} />
            ) : (
              <MapPin size={16} color={ticketingTheme.gold} />
            )}
            <span>
              {event.is_virtual ? 'Virtual event' : event.location || 'Location announced soon'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            <Users size={16} color={ticketingTheme.gold} />
            <span>
              {spotsLeft !== null
                ? `${spotsLeft} spots remaining`
                : `${committedAttendees} people registered`}
            </span>
          </div>
          {hasFundraiser ? (
            <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
              <HeartHandshake size={16} color={ticketingTheme.gold} />
              <span>
                Fundraiser progress: {formatCurrency(fundraiserCurrent)} of{' '}
                {formatCurrency(fundraiserGoal)}
              </span>
            </div>
          ) : null}
        </div>
      </TicketPanel>

      {!event.is_virtual && (parkingInfo.text || parkingInfo.pin) ? (
        <TicketPanel>
          <div
            style={{
              color: ticketingTheme.gold,
              fontSize: '0.72rem',
              textTransform: 'uppercase',
              letterSpacing: '0.1em',
              marginBottom: '0.55rem',
              display: 'flex',
              alignItems: 'center',
              gap: '0.45rem',
            }}
          >
            <Car size={14} />
            Parking & arrival
          </div>
          {parkingInfo.text ? (
            <p
              style={{
                margin: '0 0 0.75rem',
                color: ticketingTheme.text,
                lineHeight: 1.55,
                fontSize: '0.95rem',
                whiteSpace: 'pre-wrap',
              }}
            >
              {parkingInfo.text}
            </p>
          ) : null}
          {parkingInfo.pin ? (
            <a
              href={buildGoogleMapsSearchUrl(parkingInfo.pin.lat, parkingInfo.pin.lng)}
              target="_blank"
              rel="noreferrer"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                color: ticketingTheme.gold,
                fontWeight: 700,
                fontSize: '0.88rem',
                textDecoration: 'none',
              }}
            >
              <MapPin size={14} />
              Open recommended parking in Maps
            </a>
          ) : null}
        </TicketPanel>
      ) : null}
    </div>
  );
};

export default EventDetailsColumn;
