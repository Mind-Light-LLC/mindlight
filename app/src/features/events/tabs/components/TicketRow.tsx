import React from 'react';
import { getStatusColor, getCheckInColor } from './ticket-helpers';
import { EVENT_WORKSPACE_TOKENS as T, ON_ACCENT } from '../../theme/workspaceTokens';

const TicketRow = ({ ticket }) => {
  const statusColor = getStatusColor(ticket.payment_status);
  const checkInColor = getCheckInColor(ticket.check_in_status);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr',
        gap: '0.75rem',
        padding: '0.85rem 1rem',
        borderBottom: `1px solid ${T.borderSubtle}`,
        alignItems: 'center',
        fontSize: '0.8rem',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0 }}>
        <div
          style={{
            width: '32px',
            height: '32px',
            borderRadius: '10px',
            background: T.gold,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '0.7rem',
            fontWeight: '800',
            color: ON_ACCENT,
            flexShrink: 0,
          }}
        >
          {(ticket.attendee_name || ticket.attendee_email || '?')[0].toUpperCase()}
        </div>
        <div style={{ minWidth: 0 }}>
          <div
            style={{
              fontWeight: '600',
              color: T.ink,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {ticket.attendee_name || 'Guest'}
          </div>
          <div
            style={{
              fontSize: '0.7rem',
              color: T.muted,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {ticket.attendee_email}
          </div>
        </div>
      </div>

      <div
        style={{
          fontFamily: '"JetBrains Mono", "Fira Code", "SF Mono", Consolas, monospace',
          fontSize: '0.72rem',
          color: T.muted,
          background: T.borderSubtle,
          padding: '0.25rem 0.5rem',
          borderRadius: '6px',
          textAlign: 'center',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      >
        {ticket.ticket_code}
      </div>

      <div style={{ fontWeight: '700', color: T.ink, textAlign: 'center' }}>
        {ticket.is_comp ? (
          <span style={{ color: T.info, fontSize: '0.7rem', fontWeight: '600' }}>COMP</span>
        ) : (
          `$${parseFloat(ticket.total_charged || 0).toFixed(2)}`
        )}
      </div>

      <div style={{ textAlign: 'center' }}>
        <span
          style={{
            display: 'inline-block',
            padding: '0.2rem 0.6rem',
            borderRadius: '8px',
            fontSize: '0.65rem',
            fontWeight: '700',
            textTransform: 'uppercase',
            background: statusColor.bg,
            color: statusColor.text,
          }}
        >
          {ticket.payment_status || 'pending'}
        </span>
      </div>

      <div style={{ textAlign: 'center' }}>
        <span
          style={{
            display: 'inline-block',
            padding: '0.2rem 0.6rem',
            borderRadius: '8px',
            fontSize: '0.65rem',
            fontWeight: '700',
            textTransform: 'uppercase',
            background: checkInColor.bg,
            color: checkInColor.text,
          }}
        >
          {ticket.check_in_status === 'checked_in' ? '✓ In' : 'Not yet'}
        </span>
      </div>
    </div>
  );
};

export default TicketRow;
