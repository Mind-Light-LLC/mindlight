import { describe, expect, it } from 'vitest';
import {
  buildOrgGroundedEventFallback,
  mapRawEventRow,
  suggestNextDateFromPast,
} from './eventOrgDraft';

describe('eventOrgDraft', () => {
  it('grounds fallback drafts strictly in the real nonprofit mission', () => {
    const result = buildOrgGroundedEventFallback(
      'community_volunteer',
      {
        orgName: 'San Lorenzo Family Help Center',
        causeLabel: 'Food Security · Hayward, CA',
        missionSummary:
          'We support families in Alameda County by distributing nutritious food to those who need it most.',
        recentNotes: [
          { when: 'Granola · Dec 9', summary: 'Holiday pantry shift needs 40 volunteers' },
        ],
        seasonalPattern: 'December 2026',
      },
      new Date('2026-12-10T18:00:00Z'),
    );

    expect(result.kind).toBe('volunteer');
    expect(result.title).toContain('San Lorenzo Family Help Center');
    expect(result.description).toContain('distributing nutritious food');
    expect(result.provenance).toContain('Granola · Dec 9');
    expect(result.eventType).toBe('free');
  });

  it('bumps past event dates forward into the future and maps Eventbrite metadata', () => {
    const mapped = mapRawEventRow({
      id: 'evt-1',
      title: 'Holiday Food Box Packing',
      event_date: '2025-12-15T18:00:00Z',
      location: 'Hayward Pantry',
      description: 'Pack holiday boxes for local families.',
      event_type: 'free',
      current_attendees: 42,
      event_metadata: { source_platform: 'eventbrite' },
    });

    expect(mapped.sourcePlatform).toBe('eventbrite');
    expect(mapped.attendees).toBe(42);
    expect(suggestNextDateFromPast(mapped.eventDate, new Date('2026-12-10T00:00:00Z'))).toBe(
      '2026-12-15',
    );
  });
});
