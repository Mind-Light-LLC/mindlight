import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { eventsApi } from '@api';
import { useAuth } from '@contexts/AuthContext';
import { TicketPanel, TicketingShell, formatEventDateTime, ticketingTheme } from './TicketingShell';
import type { EventTicketSeat } from '@/types/ticketing';
import TicketScannerConsole, { ScanOutcome, ScannerTicket } from './TicketScannerConsole';

interface CheckInEvent {
  title?: string;
  event_date?: string;
}

const toScannerTicket = (seat: EventTicketSeat): ScannerTicket => ({
  id: seat.id,
  ticketCode: seat.ticketCode,
  attendeeName: seat.attendeeName ?? null,
  attendeeEmail: seat.attendeeEmail ?? null,
  checkInStatus: seat.checkInStatus ?? 'not_checked_in',
  seatIndex: seat.seatIndex ?? 1,
});

/**
 * Authenticated host check-in page (workspace admins). Loads the event and its
 * ticket registry, then hands the shared scanner console an authed check-in
 * function backed by eventsApi + the caller's user id (RLS enforced).
 */
const EventCheckInPage = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [event, setEvent] = useState<CheckInEvent | null>(null);
  const [seats, setSeats] = useState<EventTicketSeat[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const seatsRef = useRef<EventTicketSeat[]>([]);

  useEffect(() => {
    seatsRef.current = seats;
  }, [seats]);

  useEffect(() => {
    let mounted = true;
    const load = async () => {
      if (!id) return;
      setLoading(true);
      const [{ data: eventData, error: eventError }, { data: ticketData, error: ticketError }] =
        await Promise.all([eventsApi.getWithNonprofit(id), eventsApi.listEventTicketSeats(id)]);
      if (!mounted) return;
      if (eventError || ticketError || !eventData) {
        setLoadError(
          eventError?.message || ticketError?.message || 'Could not load event check-in data',
        );
        setLoading(false);
        return;
      }
      setEvent(eventData);
      setSeats(ticketData || []);
      setLoading(false);
    };
    load();
    return () => {
      mounted = false;
    };
  }, [id]);

  const onCheckInByCode = useCallback(
    async (code: string): Promise<ScanOutcome> => {
      const seat = seatsRef.current.find((s) => s.ticketCode === code);
      if (!seat) {
        return {
          status: 'invalid',
          message: 'That code does not match any ticket for this event.',
          ticket: null,
        };
      }
      const scannerTicket = toScannerTicket(seat);
      if (seat.paymentStatus === 'refunded') {
        return {
          status: 'refunded',
          message: 'This ticket has been refunded.',
          ticket: scannerTicket,
        };
      }
      if (seat.paymentStatus === 'cancelled') {
        return {
          status: 'cancelled',
          message: 'This ticket has been cancelled.',
          ticket: scannerTicket,
        };
      }
      if (seat.paymentStatus !== 'completed') {
        return {
          status: 'unpaid',
          message: 'This ticket is not in a completed payment state.',
          ticket: scannerTicket,
        };
      }
      if (seat.checkInStatus === 'checked_in') {
        return {
          status: 'already_checked_in',
          message: 'This guest is already checked in.',
          ticket: scannerTicket,
        };
      }

      const { data, error } = await eventsApi.checkInTicketSeat(seat.id, user.id);
      if (error || !data) {
        const unauthorized = error?.message?.toLowerCase().includes('permission');
        return {
          status: unauthorized ? 'unauthorized' : 'invalid',
          message: unauthorized
            ? 'Your account is not allowed to check in guests for this event.'
            : error.message || 'Check-in failed.',
          ticket: scannerTicket,
        };
      }

      setSeats((current) => current.map((s) => (s.id === data.id ? data : s)));
      return {
        status: 'checked_in',
        message: `${data.attendeeName || data.attendeeEmail || 'Guest'} is now checked in.`,
        ticket: toScannerTicket(data),
      };
    },
    [user?.id],
  );

  const scannerTickets = useMemo(() => seats.map(toScannerTicket), [seats]);

  return (
    <TicketingShell
      eyebrow="Host Check-In"
      title={event?.title || 'Event guest scanner'}
      subtitle={
        event
          ? `Scan QR tickets or search manually for ${formatEventDateTime(event.event_date)}. Only completed tickets for this event can be checked in.`
          : 'Load the event, open the camera scanner, and validate tickets with a manual fallback.'
      }
      onBack={() => navigate(`/event/${id}`)}
    >
      {loading ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.muted }}>Loading event and ticket registry...</div>
        </TicketPanel>
      ) : loadError ? (
        <TicketPanel>
          <div style={{ color: ticketingTheme.warning, lineHeight: 1.6 }}>{loadError}</div>
        </TicketPanel>
      ) : (
        <TicketScannerConsole tickets={scannerTickets} onCheckInByCode={onCheckInByCode} />
      )}
    </TicketingShell>
  );
};

export default EventCheckInPage;
