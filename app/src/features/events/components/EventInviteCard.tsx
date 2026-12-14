import React from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Globe, MapPin, Ticket, Users } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { EventGuestAvatars } from './EventGuestAvatars';
import { EVENT_WORKSPACE_TOKENS as T, eventsGlass, ON_ACCENT } from '../theme/workspaceTokens';
import {
  type EventDisplayRecord,
  type EventRsvpWithProfile,
  formatEventDateParts,
  getEventRsvpsForEvent,
  resolveEventHeroImage,
  resolveEventLocationLabel,
} from '../utils/eventDisplayUtils';

interface EventInviteCardProps {
  event: EventDisplayRecord;
  rsvps?: EventRsvpWithProfile[];
  tickets?: { event_id?: string | null }[];
  onClick?: () => void;
  compact?: boolean;
}

export function EventInviteCard({
  event,
  rsvps = [],
  tickets = [],
  onClick,
  compact = false,
}: EventInviteCardProps) {
  const heroImage = resolveEventHeroImage(event);
  const eventRsvps = getEventRsvpsForEvent(event.id, rsvps);
  const eventTickets = tickets.filter((t) => t.event_id === event.id);
  const isPast = new Date(event.event_date) < new Date();
  const { monthDay, year, time } = formatEventDateParts(event.event_date);
  const locationLabel = resolveEventLocationLabel(event);

  return (
    <motion.article
      whileHover={{ y: -4, borderColor: T.borderStrong }}
      onClick={onClick}
      style={{
        ...eventsGlass('surface'),
        borderRadius: radius['3xl'],
        overflow: 'hidden',
        cursor: onClick ? 'pointer' : 'default',
        opacity: isPast ? 0.78 : 1,
        display: 'flex',
        flexDirection: 'column',
        minHeight: compact ? 280 : 320,
      }}
    >
      <div
        style={{
          position: 'relative',
          height: compact ? 120 : 148,
          backgroundImage: heroImage
            ? `linear-gradient(180deg, T.borderSubtle, T.scrim), url(${heroImage})`
            : `linear-gradient(135deg, ${T.bgSurface}, ${T.bgElevated})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
        }}
      >
        <div
          style={{
            position: 'absolute',
            top: 12,
            left: 12,
            padding: '0.3rem 0.65rem',
            borderRadius: radius.full,
            background: isPast ? 'var(--ml-media-overlay-dark)' : 'var(--ml-media-overlay-light)',
            color: isPast ? 'var(--ml-media-ink-on-dark)' : T.accent,
            fontSize: typography.xs,
            fontWeight: typography.extrabold,
            textTransform: 'uppercase',
            letterSpacing: typography.wide,
          }}
        >
          {isPast ? 'Completed' : `${monthDay}, ${year}`}
        </div>
        {!isPast && (
          <div
            style={{
              position: 'absolute',
              bottom: 12,
              left: 12,
              color: ON_ACCENT,
              fontSize: typography.sm,
              fontWeight: typography.bold,
              textShadow: '0 1px 6px T.scrim',
            }}
          >
            {time}
          </div>
        )}
      </div>

      <div
        style={{
          padding: '1.1rem 1.25rem 1.25rem',
          display: 'flex',
          flexDirection: 'column',
          gap: '0.85rem',
          flex: 1,
        }}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: '0.75rem',
            alignItems: 'flex-start',
          }}
        >
          <h3
            style={{
              margin: 0,
              fontSize: typography.xl,
              fontWeight: typography.extrabold,
              color: T.ink,
              lineHeight: 1.2,
            }}
          >
            {event.title}
          </h3>
          <ChevronRight size={18} color={T.muted} style={{ flexShrink: 0, marginTop: 4 }} />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            fontSize: typography.sm,
            color: T.muted,
          }}
        >
          {event.is_virtual ? (
            <Globe size={14} color={T.muted} />
          ) : (
            <MapPin size={14} color={T.muted} />
          )}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {locationLabel}
          </span>
        </div>

        <div style={{ marginTop: 'auto', display: 'grid', gap: '0.65rem' }}>
          <EventGuestAvatars rsvps={eventRsvps} maxVisible={4} />
          <div
            style={{
              display: 'flex',
              gap: '1rem',
              fontSize: typography.sm,
              color: T.muted,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Users size={13} color={T.muted} />
              {eventRsvps.length} RSVPs
            </span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
              <Ticket size={13} color={T.muted} />
              {eventTickets.length} tickets
            </span>
          </div>
        </div>
      </div>
    </motion.article>
  );
}
