import type { CalendlyBookingReceipt } from '@api';

const ORGANIZER_EMAIL = 'contact@mindlight.studio';
const DEFAULT_DURATION_MINUTES = 30;

function resolveEventRangeMs(receipt: CalendlyBookingReceipt): { startMs: number; endMs: number } {
  const parsedStart = Date.parse(receipt.startTime);
  const startMs = Number.isFinite(parsedStart) ? parsedStart : Date.now();
  const parsedEnd = receipt.endTime ? Date.parse(receipt.endTime) : Number.NaN;
  const durationMinutes =
    receipt.durationMinutes > 0 ? receipt.durationMinutes : DEFAULT_DURATION_MINUTES;
  const endMs =
    Number.isFinite(parsedEnd) && parsedEnd > startMs
      ? parsedEnd
      : startMs + durationMinutes * 60_000;
  return { startMs, endMs };
}

function formatUtcCalendarStamp(epochMs: number): string {
  return new Date(epochMs)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
}

function escapeIcsText(raw: string): string {
  return raw
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function sanitizeSingleEmail(raw?: string): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  return /^[^\s<>"@,;:\r\n]+@[^\s<>"@,;:\r\n]+\.[^\s<>"@,;:\r\n]+$/.test(trimmed) ? trimmed : '';
}

export function buildGoogleCalendarUrl(receipt: CalendlyBookingReceipt): string {
  const { startMs, endMs } = resolveEventRangeMs(receipt);
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: receipt.eventName || 'Mind Light Discovery Call',
    dates: `${formatUtcCalendarStamp(startMs)}/${formatUtcCalendarStamp(endMs)}`,
    details: `Mind Light video call. Questions or changes: ${ORGANIZER_EMAIL}`,
    location: receipt.locationLabel || 'Video call',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function buildIcsContent(
  receipt: CalendlyBookingReceipt,
  guestEmail?: string,
  nowMs: number = Date.now(),
): string {
  const { startMs, endMs } = resolveEventRangeMs(receipt);
  const cleanGuest = sanitizeSingleEmail(guestEmail);
  const uidSeed = receipt.uri ? receipt.uri.replace(/[^a-zA-Z0-9._-]/g, '-') : `ml-${startMs}`;
  const summary = receipt.eventName || 'Mind Light Discovery Call';
  const location = receipt.locationLabel || 'Video call';
  const description = `Mind Light ${location}. Questions or changes: ${ORGANIZER_EMAIL}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Mind Light//Meeting Scheduler//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uidSeed}@mindlight.studio`,
    `DTSTAMP:${formatUtcCalendarStamp(nowMs)}`,
    `DTSTART:${formatUtcCalendarStamp(startMs)}`,
    `DTEND:${formatUtcCalendarStamp(endMs)}`,
    `SUMMARY:${escapeIcsText(summary)}`,
    `DESCRIPTION:${escapeIcsText(description)}`,
    `LOCATION:${escapeIcsText(location)}`,
    `ORGANIZER;CN=Mind Light:mailto:${ORGANIZER_EMAIL}`,
    ...(cleanGuest ? [`ATTENDEE;RSVP=TRUE;PARTSTAT=ACCEPTED:mailto:${cleanGuest}`] : []),
    'STATUS:CONFIRMED',
    'SEQUENCE:0',
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  return `${lines.join('\r\n')}\r\n`;
}

export function downloadIcsInvite(receipt: CalendlyBookingReceipt, guestEmail?: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined') return;
  const content = buildIcsContent(receipt, guestEmail);
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'mindlight-discovery-call.ics';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
