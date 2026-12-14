import React, { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Search, ShieldAlert, Ticket, XCircle } from 'lucide-react';
import {
  StatusPill,
  StatusPillTone,
  TicketButton,
  TicketPanel,
  ticketingTheme,
} from './TicketingShell';
import { useQrScanner } from './useQrScanner';

const SCANNER_ELEMENT_ID = 'mindlight-ticket-scanner';
const MANUAL_MATCH_PREVIEW_LIMIT = 10;

const resultTone: Record<string, StatusPillTone> = {
  checked_in: 'success',
  already_checked_in: 'warning',
  invalid: 'danger',
  unauthorized: 'danger',
  wrong_event: 'danger',
  unpaid: 'warning',
  refunded: 'danger',
  cancelled: 'danger',
};

export interface ScannerTicket {
  id: string;
  ticketCode: string;
  attendeeName: string | null;
  attendeeEmail: string | null;
  checkInStatus: string;
  seatIndex: number;
}

export interface ScanOutcome {
  status: string;
  message: string;
  ticket: ScannerTicket | null;
}

interface TicketScannerConsoleProps {
  tickets: ScannerTicket[];
  /** Resolve + check in a ticket by its scanned/typed code. */
  onCheckInByCode: (code: string) => Promise<ScanOutcome>;
}

const EMPTY_RESULT: ScanOutcome = { status: 'invalid', message: '', ticket: null };

/** Parse a scanned QR payload (JSON ticket or raw code) down to a ticket code. */
function codeFromScan(rawValue: string): string {
  const value = rawValue.trim();
  if (!value) return '';
  try {
    const parsed = JSON.parse(value);
    if (parsed && typeof parsed.ticketCode === 'string') return parsed.ticketCode;
  } catch {
    // plain ticket code path
  }
  return value;
}

/**
 * Camera + manual ticket check-in surface. Data source is injected via
 * onCheckInByCode, so the authed host page and the public door page share one
 * scanner UI with no duplicated camera or lookup wiring.
 */
const TicketScannerConsole = ({ tickets, onCheckInByCode }: TicketScannerConsoleProps) => {
  const [rows, setRows] = useState<ScannerTicket[]>(tickets);
  const [scannerEnabled, setScannerEnabled] = useState(false);
  const [scannerError, setScannerError] = useState('');
  const [lookup, setLookup] = useState('');
  const [activeResult, setActiveResult] = useState<ScanOutcome>(EMPTY_RESULT);

  useEffect(() => {
    setRows(tickets);
  }, [tickets]);

  const applyOutcome = (outcome: ScanOutcome) => {
    if (outcome.ticket) {
      setRows((current) =>
        current.map((row) =>
          row.id === outcome.ticket!.id ? { ...row, ...outcome.ticket! } : row,
        ),
      );
    }
    setActiveResult(outcome);
  };

  const checkIn = async (code: string) => {
    if (!code) return;
    applyOutcome(await onCheckInByCode(code));
  };

  const { resume } = useQrScanner({
    enabled: scannerEnabled,
    elementId: SCANNER_ELEMENT_ID,
    onDecode: (decodedText) => checkIn(codeFromScan(decodedText)),
    onStartError: (message) => {
      setScannerEnabled(false);
      setScannerError(message);
    },
  });

  const manualMatches = useMemo(() => {
    const term = lookup.trim().toLowerCase();
    if (!term) return [];
    return rows.filter((ticket) =>
      [ticket.ticketCode, ticket.attendeeName, ticket.attendeeEmail]
        .filter(Boolean)
        .some((value) => (value as string).toLowerCase().includes(term)),
    );
  }, [lookup, rows]);

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(300px, 420px) 1fr', gap: '1rem' }}>
      <TicketPanel>
        <div style={{ display: 'grid', gap: '1rem' }}>
          <TicketButton
            variant={scannerEnabled ? 'secondary' : 'primary'}
            onClick={() => setScannerEnabled((value) => !value)}
          >
            <Camera size={16} />
            {scannerEnabled ? 'Stop scanner' : 'Start scanner'}
          </TicketButton>

          <div
            id={SCANNER_ELEMENT_ID}
            style={{
              minHeight: '300px',
              borderRadius: '22px',
              overflow: 'hidden',
              background: 'rgba(255,255,255,0.04)',
              border: `1px solid ${ticketingTheme.borderSoft}`,
            }}
          />

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.6rem',
                color: ticketingTheme.muted,
              }}
            >
              <Search size={16} color={ticketingTheme.gold} />
              Manual lookup
            </div>
            <input
              value={lookup}
              onChange={(event) => setLookup(event.target.value)}
              placeholder="Search by ticket code, attendee name, or email"
              style={{
                width: '100%',
                borderRadius: '16px',
                border: `1px solid ${ticketingTheme.borderSoft}`,
                background: 'rgba(255,255,255,0.04)',
                color: ticketingTheme.text,
                padding: '0.95rem 1rem',
                outline: 'none',
              }}
            />
          </div>

          {scannerError ? (
            <div style={{ color: ticketingTheme.warning, lineHeight: 1.6 }}>{scannerError}</div>
          ) : null}
        </div>
      </TicketPanel>

      <div style={{ display: 'grid', gap: '1rem' }}>
        <TicketPanel>
          <div style={{ display: 'grid', gap: '0.8rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
              <StatusPill tone={resultTone[activeResult.status] || 'default'}>
                {activeResult.message ? activeResult.status.replace('_', ' ') : 'Awaiting scan'}
              </StatusPill>
            </div>

            {activeResult.message ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.75rem',
                  color:
                    activeResult.status === 'checked_in'
                      ? ticketingTheme.success
                      : ticketingTheme.text,
                }}
              >
                {activeResult.status === 'checked_in' ? (
                  <CheckCircle2 size={20} />
                ) : (
                  <ShieldAlert size={20} />
                )}
                <div>{activeResult.message}</div>
              </div>
            ) : (
              <div style={{ color: ticketingTheme.muted }}>
                Scan a QR code to validate and check in a guest.
              </div>
            )}

            {activeResult.ticket ? (
              <div style={{ display: 'grid', gap: '0.55rem', color: ticketingTheme.muted }}>
                <div>
                  Guest: {activeResult.ticket.attendeeName || activeResult.ticket.attendeeEmail}
                </div>
                <div>Ticket code: {activeResult.ticket.ticketCode}</div>
                <div>Seat: {activeResult.ticket.seatIndex}</div>
              </div>
            ) : null}

            {activeResult.status === 'checked_in' && scannerEnabled ? (
              <div>
                <TicketButton
                  variant="secondary"
                  onClick={async () => {
                    await resume();
                    setActiveResult(EMPTY_RESULT);
                  }}
                >
                  <Camera size={16} />
                  Scan next ticket
                </TicketButton>
              </div>
            ) : null}
          </div>
        </TicketPanel>

        <TicketPanel>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '1rem',
              marginBottom: '1rem',
            }}
          >
            <div style={{ fontSize: '1rem', fontWeight: 800 }}>Manual matches</div>
            <StatusPill tone="gold">{manualMatches.length} results</StatusPill>
          </div>

          <div style={{ display: 'grid', gap: '0.75rem' }}>
            {/* Declared preview cap: manual door-lookup results narrow via the search box above; full match count is shown in the StatusPill. */}
            {manualMatches.slice(0, MANUAL_MATCH_PREVIEW_LIMIT).map((ticket) => (
              <div
                key={ticket.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.9rem',
                  padding: '0.95rem 1rem',
                  borderRadius: '18px',
                  border: `1px solid ${ticketingTheme.borderSoft}`,
                  background: 'rgba(255,255,255,0.03)',
                }}
              >
                <div style={{ display: 'grid', gap: '0.2rem' }}>
                  <div style={{ fontWeight: 700 }}>
                    {ticket.attendeeName || ticket.attendeeEmail || 'Guest'}
                  </div>
                  <div style={{ color: ticketingTheme.muted, fontSize: '0.88rem' }}>
                    {ticket.ticketCode}
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
                  {ticket.checkInStatus === 'checked_in' ? (
                    <CheckCircle2 size={18} color={ticketingTheme.success} />
                  ) : (
                    <XCircle size={18} color={ticketingTheme.warning} />
                  )}
                  <TicketButton variant="secondary" onClick={() => checkIn(ticket.ticketCode)}>
                    <Ticket size={16} />
                    Check in
                  </TicketButton>
                </div>
              </div>
            ))}

            {lookup && manualMatches.length === 0 ? (
              <div style={{ color: ticketingTheme.muted }}>
                No tickets match that code, name, or email.
              </div>
            ) : null}
          </div>
        </TicketPanel>
      </div>
    </div>
  );
};

export default TicketScannerConsole;
