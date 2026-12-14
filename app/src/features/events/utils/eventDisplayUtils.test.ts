import { describe, expect, it } from 'vitest';
import {
  computeDaysUntilEvent,
  formatNextEventEyebrow,
  getEventRsvpsForEvent,
  resolveEventHeroImage,
  resolveEventLocationLabel,
} from './eventDisplayUtils';

describe('eventDisplayUtils', () => {
  it('prefers header_image_url over fallbacks', () => {
    expect(
      resolveEventHeroImage({
        id: '1',
        title: 'Gala',
        event_date: '2026-07-01T18:00:00Z',
        header_image_url: 'https://example.org/cover.jpg',
      }),
    ).toBe('https://example.org/cover.jpg');
  });

  it('labels virtual events as online and prefers venue when provided', () => {
    expect(
      resolveEventLocationLabel({
        id: '1',
        title: 'Webinar',
        event_date: '2026-07-01T18:00:00Z',
        is_virtual: true,
        location: '123 Main',
      }),
    ).toBe('Online event');

    expect(
      resolveEventLocationLabel({
        id: '2',
        title: 'Dinner',
        event_date: '2026-11-14T18:30:00',
        venue: 'Polish Hall, Mission',
        location: '3040 22nd St, San Francisco',
      }),
    ).toBe('Polish Hall, Mission');
  });

  it('computes days until event and formats the next-event eyebrow', () => {
    const now = new Date(2026, 9, 26, 12, 0, 0);
    expect(computeDaysUntilEvent('2026-11-14T18:30:00', now)).toBe(19);
    expect(formatNextEventEyebrow('2026-11-14T18:30:00', now)).toBe('NEXT · IN 19 DAYS');
    expect(formatNextEventEyebrow('2026-10-26T18:30:00', now)).toBe('NEXT · TODAY');
    expect(formatNextEventEyebrow('2026-10-27T18:30:00', now)).toBe('NEXT · IN 1 DAY');
    expect(formatNextEventEyebrow(null, now)).toBe('NEXT EVENT · NONE SCHEDULED');
  });

  it('filters cancelled rsvps from guest lists', () => {
    const rsvps = getEventRsvpsForEvent('evt-1', [
      { event_id: 'evt-1', status: 'committed' },
      { event_id: 'evt-1', status: 'cancelled' },
      { event_id: 'evt-2', status: 'committed' },
    ]);
    expect(rsvps).toHaveLength(1);
    expect(rsvps[0]?.status).toBe('committed');
  });
});
