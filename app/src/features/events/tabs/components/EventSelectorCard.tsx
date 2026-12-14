import React from 'react';
import { motion } from 'framer-motion';
import { ArrowRight } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import { EVENT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../theme/workspaceTokens';
const EventSelectorCard = ({ event, isSelected, onClick, ticketCount, rsvpCount, revenue }) => {
  const isPast = new Date(event.event_date) < new Date();
  const isFree = event.event_type === 'free';

  return (
    <motion.button
      whileHover={{ scale: 1.01, y: -2 }}
      whileTap={{ scale: 0.99 }}
      onClick={onClick}
      style={{
        width: '100%',
        textAlign: 'left',
        background: isSelected ? T.accentSoft : T.card,
        border: `1px solid ${isSelected ? T.accent : T.borderSubtle}`,
        borderRadius: radius['2xl'],
        padding: '1rem 1.25rem',
        cursor: 'pointer',
        transition: 'all 0.25s ease',
        display: 'flex',
        alignItems: 'center',
        gap: '1rem',
        opacity: isPast ? 0.7 : 1,
        position: 'relative',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          minWidth: '52px',
          height: '52px',
          borderRadius: radius.xl,
          background: isSelected ? T.accent : isPast ? T.borderSubtle : T.accentSoft,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '1px',
        }}
      >
        <span
          style={{
            fontSize: typography.xxs,
            fontWeight: typography.extrabold,
            textTransform: 'uppercase',
            color: isSelected ? ON_ACCENT : isPast ? T.muted : T.accent,
            letterSpacing: typography.wide,
          }}
        >
          {new Date(event.event_date).toLocaleDateString('en-US', { month: 'short' })}
        </span>
        <span
          style={{
            fontSize: typography.xl,
            fontWeight: typography.black,
            color: isSelected ? ON_ACCENT : isPast ? T.muted : T.ink,
            lineHeight: 1,
          }}
        >
          {new Date(event.event_date).getDate()}
        </span>
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: typography.md,
            fontWeight: typography.bold,
            color: T.ink,
            marginBottom: '0.25rem',
            whiteSpace: 'nowrap',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
          }}
        >
          {event.title}
        </div>
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
          {isFree ? (
            <span
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                color: T.info,
                background: `${T.info}1A`,
                padding: '0.15rem 0.5rem',
                borderRadius: radius.sm,
              }}
            >
              FREE
            </span>
          ) : (
            /* Paid-ticket price badge: financial semantic, stays green. */
            <span
              style={{
                fontSize: typography.xs,
                fontWeight: typography.bold,
                color: T.success,
                background: T.successSoft,
                padding: '0.15rem 0.5rem',
                borderRadius: radius.sm,
              }}
            >
              ${parseFloat(event.ticket_price || 0).toFixed(0)}
            </span>
          )}
          <span style={{ fontSize: typography.sm, color: T.muted }}>
            {ticketCount > 0 ? `${ticketCount} tickets` : `${rsvpCount} RSVPs`}
          </span>
          {revenue > 0 && (
            /* Per-event revenue: financial semantic, stays green. */
            <span
              style={{
                fontSize: typography.sm,
                color: T.success,
                fontWeight: typography.semibold,
              }}
            >
              ${revenue.toLocaleString()}
            </span>
          )}
        </div>
      </div>

      <ArrowRight
        size={16}
        color={isSelected ? T.accent : T.faint}
        style={{ flexShrink: 0, transition: 'color 0.2s' }}
      />
    </motion.button>
  );
};

export default EventSelectorCard;
