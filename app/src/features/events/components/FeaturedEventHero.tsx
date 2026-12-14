import React from 'react';
import { motion } from 'framer-motion';
import { Calendar, ExternalLink, MapPin, Share2, Sparkles } from 'lucide-react';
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
  eventInvitePath,
} from '../utils/eventDisplayUtils';

interface FeaturedEventHeroProps {
  event: EventDisplayRecord;
  rsvps?: EventRsvpWithProfile[];
  onSelect?: () => void;
  onShare?: () => void;
}

export function FeaturedEventHero({
  event,
  rsvps = [],
  onSelect,
  onShare,
}: FeaturedEventHeroProps) {
  const heroImage = resolveEventHeroImage(event);
  const eventRsvps = getEventRsvpsForEvent(event.id, rsvps);
  const { weekday, monthDay, year, time } = formatEventDateParts(event.event_date);
  const locationLabel = resolveEventLocationLabel(event);

  const handleShare = () => {
    if (onShare) {
      onShare();
      return;
    }
    const url = `${window.location.origin}${eventInvitePath(event.id)}`;
    void navigator.clipboard?.writeText(url);
  };

  return (
    <motion.div
      whileHover={{ scale: 1.005 }}
      onClick={onSelect}
      style={{
        ...eventsGlass('surface'),
        borderRadius: radius['4xl'],
        overflow: 'hidden',
        cursor: onSelect ? 'pointer' : 'default',
        marginBottom: '1.5rem',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
        minHeight: 280,
      }}
    >
      <div
        style={{
          position: 'relative',
          minHeight: 280,
          backgroundImage: heroImage
            ? `linear-gradient(135deg, rgba(0,0,0,0.15), T.scrim), url(${heroImage})`
            : `linear-gradient(135deg, ${T.bgSurface}, ${T.bgElevated})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <div
          style={{
            alignSelf: 'flex-start',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '0.35rem',
            padding: '0.35rem 0.75rem',
            borderRadius: radius.full,
            background: 'var(--ml-media-overlay-light)',
            color: 'var(--ml-media-ink-on-light)',
            fontSize: typography.xs,
            fontWeight: typography.extrabold,
            textTransform: 'uppercase',
            letterSpacing: typography.wide,
          }}
        >
          <Sparkles size={12} /> Next up
        </div>

        <div>
          <div
            style={{
              color: ON_ACCENT,
              fontSize: typography.sm,
              fontWeight: typography.bold,
              marginBottom: '0.35rem',
              textShadow: '0 1px 8px T.scrim',
            }}
          >
            {weekday} · {monthDay}, {year} · {time}
          </div>
          <h2
            style={{
              margin: 0,
              color: ON_ACCENT,
              fontSize: typography['4xl'],
              fontWeight: typography.extrabold,
              lineHeight: 1.05,
              textShadow: '0 2px 16px T.scrim',
            }}
          >
            {event.title}
          </h2>
        </div>
      </div>

      <div
        style={{
          padding: '1.5rem',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'grid', gap: '0.75rem' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: T.muted,
            }}
          >
            <MapPin size={16} color={T.muted} />
            <span style={{ fontSize: typography.base }}>{locationLabel}</span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              color: T.muted,
            }}
          >
            <Calendar size={16} color={T.muted} />
            <span style={{ fontSize: typography.base }}>
              {event.event_type === 'paid' ? 'Paid tickets' : 'Open RSVP'}
            </span>
          </div>
          <EventGuestAvatars rsvps={eventRsvps} />
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem' }}>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelect?.();
            }}
            style={{
              flex: 1,
              minWidth: 120,
              padding: '0.7rem 1rem',
              borderRadius: radius.lg,
              border: 'none',
              background: T.accent,
              color: ON_ACCENT,
              fontWeight: typography.extrabold,
              fontSize: typography.sm,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.4rem',
            }}
          >
            <ExternalLink size={14} /> Manage event
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleShare();
            }}
            style={{
              padding: '0.7rem 1rem',
              borderRadius: radius.lg,
              border: `1px solid ${T.borderSubtle}`,
              background: T.accentSoft,
              color: T.ink,
              fontWeight: typography.extrabold,
              fontSize: typography.sm,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
            }}
          >
            <Share2 size={14} /> Copy invite link
          </button>
        </div>
      </div>
    </motion.div>
  );
}
