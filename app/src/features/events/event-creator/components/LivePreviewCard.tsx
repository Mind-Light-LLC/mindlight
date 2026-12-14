import React from 'react';
import { Calendar, Unlock, Lock, Clock, Globe, MapPin, Eye, Car } from 'lucide-react';
import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

export const LivePreviewCard = ({
  eventData,
  activeFeatures = [],
  nonprofit,
  formatDate,
  formatTime,
}) => {
  return (
    <div style={{ position: 'sticky', top: '80px' }}>
      <div
        style={{
          background: '#fff',
          borderRadius: '24px',
          border: '1px solid rgba(0,0,0,0.08)',
          overflow: 'hidden',
          boxShadow: '0 4px 24px rgba(0,0,0,0.06)',
        }}
      >
        {/* Preview image */}
        <div
          style={{
            width: '100%',
            height: '200px',
            background: eventData.header_image_url
              ? `url(${eventData.header_image_url}) center/cover`
              : T.bgSurface,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
          }}
        >
          {!eventData.header_image_url && <Calendar size={40} color={T.faint} />}
          {/* Badge */}
          <div
            style={{
              position: 'absolute',
              top: '12px',
              right: '12px',
              background: eventData.is_public ? 'rgba(34,197,94,0.9)' : 'rgba(0,0,0,0.6)',
              color: '#fff',
              padding: '0.25rem 0.6rem',
              borderRadius: '20px',
              fontSize: '0.6rem',
              fontWeight: '700',
              display: 'flex',
              alignItems: 'center',
              gap: '0.3rem',
            }}
          >
            {eventData.is_public ? (
              <>
                <Unlock size={10} /> Public
              </>
            ) : (
              <>
                <Lock size={10} /> Private
              </>
            )}
          </div>
        </div>

        {/* Preview content */}
        <div style={{ padding: '1.25rem' }}>
          <h3
            style={{
              fontSize: '1.2rem',
              fontWeight: '800',
              color: 'var(--ml-media-ink-on-light)',
              margin: '0 0 0.75rem',
              lineHeight: 1.3,
            }}
          >
            {eventData.title || 'Your Event Name'}
          </h3>

          {eventData.event_date && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.5rem',
                fontSize: '0.8rem',
                color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 72%, transparent)',
              }}
            >
              <Clock size={14} color="#D4AF37" />
              {formatDate(eventData.event_date)} · {formatTime(eventData.event_date)}
            </div>
          )}

          {(eventData.location || eventData.virtual_link) && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                marginBottom: '0.75rem',
                fontSize: '0.8rem',
                color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 72%, transparent)',
              }}
            >
              {eventData.is_virtual ? (
                <Globe size={14} color="#3498DB" />
              ) : (
                <MapPin size={14} color="#e74c3c" />
              )}
              {eventData.is_virtual ? eventData.virtual_link : eventData.location}
            </div>
          )}

          {eventData.description && (
            <p
              style={{
                fontSize: '0.8rem',
                color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 58%, transparent)',
                lineHeight: 1.6,
                margin: '0 0 1rem',
                display: '-webkit-box',
                WebkitLineClamp: 3,
                WebkitBoxOrient: 'vertical',
                overflow: 'hidden',
              }}
            >
              {eventData.description}
            </p>
          )}

          {activeFeatures.includes('parking') &&
          (eventData.parking_info ||
            (eventData.parking_lat != null && eventData.parking_lng != null)) ? (
            <div
              style={{
                fontSize: '0.72rem',
                color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 72%, transparent)',
                marginBottom: '0.75rem',
                padding: '0.55rem 0.65rem',
                borderRadius: '10px',
                background: T.bgSurface,
                border: `1px solid ${T.borderSubtle}`,
                lineHeight: 1.45,
              }}
            >
              <span
                style={{
                  fontWeight: 800,
                  color: 'var(--ml-color-accent-gold)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <Car size={12} color="#D4AF37" /> Parking
              </span>
              {eventData.parking_info ? (
                <span style={{ display: 'block', marginTop: 4 }}>{eventData.parking_info}</span>
              ) : (
                <span
                  style={{
                    display: 'block',
                    marginTop: 4,
                    color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 50%, transparent)',
                  }}
                >
                  Map pin set for email + public page
                </span>
              )}
            </div>
          ) : null}

          {/* Ticket badge */}
          <div
            style={{
              background: '#f8f8f8',
              borderRadius: '12px',
              padding: '0.75rem 1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div>
              <div
                style={{
                  fontSize: '0.6rem',
                  color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 50%, transparent)',
                  fontWeight: '700',
                  textTransform: 'uppercase',
                }}
              >
                {eventData.event_type === 'paid'
                  ? 'Ticket Price'
                  : eventData.event_type === 'donation_suggested'
                    ? 'Suggested Donation'
                    : 'Free Event'}
              </div>
              <div style={{ fontSize: '1.1rem', fontWeight: '800', color: '#D4AF37' }}>
                {eventData.event_type === 'paid' && eventData.ticket_price
                  ? `$${eventData.ticket_price}`
                  : eventData.event_type === 'free'
                    ? 'FREE'
                    : 'Pay What You Can'}
              </div>
            </div>
            {eventData.max_capacity && (
              <div style={{ textAlign: 'right' }}>
                <div
                  style={{
                    fontSize: '0.6rem',
                    color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 50%, transparent)',
                    fontWeight: '700',
                    textTransform: 'uppercase',
                  }}
                >
                  Spots
                </div>
                <div
                  style={{
                    fontSize: '1rem',
                    fontWeight: '800',
                    color: 'var(--ml-media-ink-on-light)',
                  }}
                >
                  {eventData.max_capacity}
                </div>
              </div>
            )}
          </div>

          {/* RSVP Button Preview */}
          <div
            style={{
              marginTop: '0.75rem',
              background: '#1a1a1a',
              borderRadius: '12px',
              padding: '0.75rem',
              textAlign: 'center',
              color: '#fff',
              fontSize: '0.8rem',
              fontWeight: '700',
            }}
          >
            {eventData.event_type === 'paid' ? '🎟️ Get Tickets' : '✋ RSVP'}
          </div>
        </div>

        {/* Hosted by */}
        <div
          style={{
            borderTop: '1px solid rgba(0,0,0,0.06)',
            padding: '0.75rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            fontSize: '0.7rem',
            color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 50%, transparent)',
          }}
        >
          <div
            style={{
              width: '20px',
              height: '20px',
              borderRadius: '6px',
              background: '#D4AF37',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: '0.5rem',
              fontWeight: '800',
            }}
          >
            {nonprofit?.name?.[0] || 'M'}
          </div>
          Hosted by {nonprofit?.name || 'Your Organization'}
        </div>
      </div>

      {/* Preview label */}
      <div
        style={{
          textAlign: 'center',
          marginTop: '0.75rem',
          fontSize: '0.65rem',
          color: 'color-mix(in srgb, var(--ml-media-ink-on-light) 35%, transparent)',
          fontWeight: '600',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '0.4rem',
        }}
      >
        <Eye size={12} /> Live Preview
      </div>
    </div>
  );
};
