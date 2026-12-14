import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { eventsApi } from '@api';
import { TicketPanel, TicketingShell, formatEventDateTime, ticketingTheme } from './TicketingShell';
import TicketScannerConsole, { ScanOutcome, ScannerTicket } from './TicketScannerConsole';

interface DoorEvent {
  id: string;
  title: string;
  eventDate: string | null;
  nonprofit: { name?: string | null } | null;
}

/**
 * Public door check-in page (no login). A volunteer opens /checkin/:token on
 * their phone; the token is the only credential. All resolve + check-in calls
 * go through the token-gated event-checkin Edge function, which scopes every
 * write to the token's own event and refuses expired or revoked tokens.
 */
const DoorCheckInPage = () => {
  const { token } = useParams();
  const [event, setEvent] = useState<DoorEvent | null>(null);
  const [tickets, setTickets] = useState<ScannerTicket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!token) return;
      setLoading(true);
      const { data, error: resolveError } = await eventsApi.resolveCheckinToken(token);
      if (!mounted) return;
      if (resolveError || !data?.event) {
        setError(
          resolveError?.message ||
            'This check-in link is invalid, expired, or has been revoked. Ask the event host for a fresh link.',
        );
        setLoading(false);
        return;
      }
      setEvent(data.event);
      setTickets(data.tickets || []);
      setLoading(false);
    };
    load();
    return () => {
      mounted = false;
    };
  }, [token]);

  const onCheckInByCode = useCallback(
    async (code: string): Promise<ScanOutcome> => {
      if (!token) {
        return { status: 'invalid', message: 'Missing check-in link.', ticket: null };
      }
      const { data, error: checkInError } = await eventsApi.checkInByToken(token, code);
      if (checkInError || !data) {
        return {
          status: 'unauthorized',
          message: checkInError?.message || 'Check-in failed. The link may have expired.',
          ticket: null,
        };
      }
      return data as ScanOutcome;
    },
    [token],
  );

  const subtitle = useMemo(() => {
    if (!event) return 'Loading the guest list for this check-in link...';
    const when = event.eventDate ? formatEventDateTime(event.eventDate) : 'this event';
    return `Scan QR tickets or search manually for ${when}. Only completed tickets can be checked in.`;
  }, [event]);

  return (
    <TicketingShell
      eyebrow={event?.nonprofit?.name ? `${event.nonprofit.name} · Door Check-In` : 'Door Check-In'}
      title={event?.title || 'Event guest scanner'}
      subtitle={subtitle}
    >
      {loading ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.muted }}>Loading the guest list...</div>
        </TicketPanel>
      ) : error ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.warning, lineHeight: 1.6 }}>{error}</div>
        </TicketPanel>
      ) : (
        <TicketScannerConsole tickets={tickets} onCheckInByCode={onCheckInByCode} />
      )}
    </TicketingShell>
  );
};

export default DoorCheckInPage;
