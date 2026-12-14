import { describe, expect, it, vi } from 'vitest';
import type { CalendlyBookingReceipt } from '@api';
import { buildGoogleCalendarUrl, buildIcsContent, downloadIcsInvite } from './icsInvite';

const SAMPLE_RECEIPT: CalendlyBookingReceipt = {
  uri: 'mindlight://booking/1794938400000',
  startTime: '2026-11-17T18:00:00.000Z',
  endTime: '2026-11-17T18:30:00.000Z',
  cancelUrl: null,
  rescheduleUrl: null,
  status: 'active',
  eventName: 'Mind Light Discovery Call',
  durationMinutes: 30,
  locationLabel: 'Video call',
};

describe('icsInvite', () => {
  it('builds a Google Calendar TEMPLATE link with UTC start and end timestamps', () => {
    const url = new URL(buildGoogleCalendarUrl(SAMPLE_RECEIPT));
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe('Mind Light Discovery Call');
    expect(url.searchParams.get('dates')).toBe('20261117T180000Z/20261117T183000Z');
    expect(url.searchParams.get('location')).toBe('Video call');
  });

  it('builds valid RFC-5545 .ics calendar content and sanitizes attendee email', () => {
    const ics = buildIcsContent(
      { ...SAMPLE_RECEIPT, endTime: null },
      'jordan@bayareaorg.org',
      Date.parse('2026-11-16T17:00:00.000Z'),
    );
    expect(ics).toContain('BEGIN:VCALENDAR\r\n');
    expect(ics).toContain('DTSTART:20261117T180000Z\r\n');
    expect(ics).toContain('DTEND:20261117T183000Z\r\n');
    expect(ics).toContain('SUMMARY:Mind Light Discovery Call\r\n');
    expect(ics).toContain('ORGANIZER;CN=Mind Light:mailto:contact@mindlight.studio\r\n');
    expect(ics).toContain('ATTENDEE;RSVP=TRUE;PARTSTAT=ACCEPTED:mailto:jordan@bayareaorg.org\r\n');
  });

  it('triggers a Blob .ics download and revokes the object URL', () => {
    const createUrlSpy = vi
      .spyOn(URL, 'createObjectURL')
      .mockReturnValue('blob:https://mindlight.studio/invite-1');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);

    downloadIcsInvite(SAMPLE_RECEIPT, 'jordan@bayareaorg.org');

    expect(createUrlSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeUrlSpy).toHaveBeenCalledWith('blob:https://mindlight.studio/invite-1');

    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
