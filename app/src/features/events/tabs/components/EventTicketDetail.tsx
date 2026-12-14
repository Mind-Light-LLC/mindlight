import React, { useState, useMemo } from 'react';
import { Search, Ticket } from 'lucide-react';
import { radius, typography } from '@styles/tokens';
import TicketRow from './TicketRow';
import { EVENT_WORKSPACE_TOKENS as T } from '../../theme/workspaceTokens';

const EventTicketDetail = ({ event, eventTickets, eventRsvps }) => {
  const [filter, setFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Memoized so the filteredTickets memo below can name them as dependencies
  // without a fresh array on every render defeating the memo entirely.
  const completedTickets = useMemo(
    () => eventTickets.filter((t) => t.payment_status === 'completed'),
    [eventTickets],
  );
  const pendingTickets = useMemo(
    () => eventTickets.filter((t) => t.payment_status === 'pending'),
    [eventTickets],
  );
  const checkedIn = useMemo(
    () => eventTickets.filter((t) => t.check_in_status === 'checked_in'),
    [eventTickets],
  );
  const isFree = event.event_type === 'free';

  const filteredTickets = useMemo(() => {
    let list = eventTickets;
    if (filter === 'completed') list = completedTickets;
    else if (filter === 'pending') list = pendingTickets;
    else if (filter === 'checked_in') list = checkedIn;

    if (searchTerm.trim()) {
      const term = searchTerm.toLowerCase();
      list = list.filter(
        (t) =>
          (t.attendee_name || '').toLowerCase().includes(term) ||
          (t.attendee_email || '').toLowerCase().includes(term) ||
          (t.ticket_code || '').toLowerCase().includes(term),
      );
    }
    return list;
  }, [eventTickets, filter, searchTerm, completedTickets, pendingTickets, checkedIn]);

  return (
    <div>
      {/* Ticket Table */}
      {eventTickets.length > 0 || (isFree && eventRsvps.length > 0) ? (
        <div
          style={{
            background: T.card,
            border: `1px solid ${T.borderSubtle}`,
            borderRadius: radius['3xl'],
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '1rem 1.25rem',
              borderBottom: `1px solid ${T.borderSubtle}`,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '0.75rem',
              flexWrap: 'wrap',
            }}
          >
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              {['all', 'completed', 'pending', 'checked_in'].map((f) => (
                <button
                  key={f}
                  onClick={() => setFilter(f)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: radius.md,
                    fontSize: typography.sm,
                    fontWeight: typography.bold,
                    border: 'none',
                    cursor: 'pointer',
                    background: filter === f ? T.accentSoft : T.borderSubtle,
                    color: filter === f ? T.accent : T.muted,
                    transition: 'all 0.2s',
                  }}
                >
                  {f === 'all'
                    ? `All (${eventTickets.length})`
                    : f === 'completed'
                      ? `Paid (${completedTickets.length})`
                      : f === 'pending'
                        ? `Pending (${pendingTickets.length})`
                        : `Checked In (${checkedIn.length})`}
                </button>
              ))}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                background: T.borderSubtle,
                borderRadius: radius.base,
                padding: '0.4rem 0.75rem',
                minWidth: '180px',
              }}
            >
              <Search size={14} color={T.muted} />
              <input
                type="text"
                placeholder="Search attendees..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  outline: 'none',
                  fontSize: typography.sm,
                  color: T.ink,
                  width: '100%',
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '2fr 1fr 1fr 1fr 1fr',
              gap: '0.75rem',
              padding: '0.6rem 1rem',
              fontSize: typography.xs,
              fontWeight: typography.extrabold,
              color: T.muted,
              textTransform: 'uppercase',
              letterSpacing: typography.wide,
              borderBottom: `1px solid ${T.borderSubtle}`,
              background: T.borderSubtle,
            }}
          >
            <span>Attendee</span>
            <span style={{ textAlign: 'center' }}>Ticket Code</span>
            <span style={{ textAlign: 'center' }}>Amount</span>
            <span style={{ textAlign: 'center' }}>Status</span>
            <span style={{ textAlign: 'center' }}>Check-in</span>
          </div>

          <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
            {filteredTickets.length > 0 ? (
              filteredTickets.map((ticket) => <TicketRow key={ticket.id} ticket={ticket} />)
            ) : (
              <div
                style={{
                  padding: '2rem',
                  textAlign: 'center',
                  color: T.muted,
                  fontSize: typography.base,
                }}
              >
                {`No tickets match "${filter === 'all' ? searchTerm : filter}"`}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div
          style={{
            background: T.card,
            border: `1px dashed ${T.borderStrong}`,
            borderRadius: radius['3xl'],
            padding: '3rem 2rem',
            textAlign: 'center',
          }}
        >
          <Ticket size={28} color={T.muted} style={{ marginBottom: '0.75rem' }} />
          <h4
            style={{
              fontSize: typography.lg,
              fontWeight: typography.bold,
              color: T.ink,
              margin: '0 0 0.5rem',
            }}
          >
            No Tickets Sold Yet
          </h4>
          <p style={{ fontSize: typography.base, color: T.muted, margin: 0 }}>
            {isFree
              ? 'This is a free event. RSVPs will appear here once attendees register.'
              : 'Share your event to start selling tickets. Sales and check-in data will appear here.'}
          </p>
        </div>
      )}
    </div>
  );
};

export default EventTicketDetail;
