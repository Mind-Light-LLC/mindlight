import { describe, expect, it } from 'vitest';

import {
  describeEventPlace,
  eventKind,
  formatEventDay,
  formatEventTime,
  isCancelled,
  isVolunteerDay,
  registrationOf,
  splitEventsByDate,
  type VolunteerEventRecord,
} from './volunteerEvents';

/**
 * Dates are pinned relative to NOW rather than to a wall-clock date, and every
 * formatting assertion passes an explicit `timeZone`. A fixture pinned to a
 * calendar date decays, and one that reads the runner's timezone passes on a
 * laptop and fails in CI.
 */
const NOW = '2026-08-25T12:00:00.000Z';
const UTC = { timeZone: 'UTC' } as const;

const event = (over: Partial<VolunteerEventRecord> & { id: string }): VolunteerEventRecord => ({
  title: 'Some event',
  event_date: NOW,
  ...over,
});

describe('splitEventsByDate', () => {
  it('puts future events in upcoming, soonest first', () => {
    const { upcoming } = splitEventsByDate(
      [
        event({ id: 'later', event_date: '2026-09-10T00:00:00.000Z' }),
        event({ id: 'sooner', event_date: '2026-08-26T00:00:00.000Z' }),
      ],
      NOW,
    );

    expect(upcoming.map((e) => e.id)).toEqual(['sooner', 'later']);
  });

  it('puts past events in past, most recent first', () => {
    const { past } = splitEventsByDate(
      [
        event({ id: 'older', event_date: '2026-06-01T00:00:00.000Z' }),
        event({ id: 'recent', event_date: '2026-08-20T00:00:00.000Z' }),
      ],
      NOW,
    );

    expect(past.map((e) => e.id)).toEqual(['recent', 'older']);
  });

  it('keeps a cancelled future event out of upcoming', () => {
    const { upcoming, past } = splitEventsByDate(
      [event({ id: 'off', event_date: '2026-09-01T00:00:00.000Z', status: 'cancelled' })],
      NOW,
    );

    expect(upcoming).toHaveLength(0);
    expect(past).toHaveLength(0);
  });

  it('still shows a cancelled event that already happened', () => {
    const { past } = splitEventsByDate(
      [event({ id: 'was-off', event_date: '2026-07-01T00:00:00.000Z', status: 'Cancelled' })],
      NOW,
    );

    expect(past.map((e) => e.id)).toEqual(['was-off']);
  });

  it('drops a row whose date cannot be read rather than guessing a side', () => {
    const { upcoming, past } = splitEventsByDate(
      [event({ id: 'junk', event_date: 'not-a-date' }), event({ id: 'none', event_date: null })],
      NOW,
    );

    expect(upcoming).toHaveLength(0);
    expect(past).toHaveLength(0);
  });

  it('treats an event starting exactly now as upcoming', () => {
    const { upcoming } = splitEventsByDate([event({ id: 'now', event_date: NOW })], NOW);
    expect(upcoming.map((e) => e.id)).toEqual(['now']);
  });
});

describe('isCancelled', () => {
  it('is case insensitive and false for every other status', () => {
    expect(isCancelled(event({ id: 'a', status: 'CANCELLED' }))).toBe(true);
    expect(isCancelled(event({ id: 'b', status: 'published' }))).toBe(false);
    expect(isCancelled(event({ id: 'c' }))).toBe(false);
  });
});

describe('eventKind / isVolunteerDay', () => {
  it("reads the composer's kind out of event_metadata", () => {
    expect(eventKind(event({ id: 'a', event_metadata: { kind: 'volunteer' } }))).toBe('volunteer');
    expect(isVolunteerDay(event({ id: 'a', event_metadata: { kind: 'volunteer' } }))).toBe(true);
    expect(isVolunteerDay(event({ id: 'b', event_metadata: { kind: 'gala' } }))).toBe(false);
  });

  it('returns null for metadata shapes that carry no usable kind', () => {
    expect(eventKind(event({ id: 'a' }))).toBeNull();
    expect(eventKind(event({ id: 'b', event_metadata: null }))).toBeNull();
    expect(eventKind(event({ id: 'c', event_metadata: ['volunteer'] }))).toBeNull();
    expect(eventKind(event({ id: 'd', event_metadata: { kind: '  ' } }))).toBeNull();
    expect(eventKind(event({ id: 'e', event_metadata: { kind: 7 } }))).toBeNull();
  });
});

describe('formatEventDay', () => {
  it('formats a readable day in the given timezone', () => {
    expect(formatEventDay('2026-09-13T18:30:00.000Z', UTC)).toBe('Sun, Sep 13, 2026');
  });

  it('returns null rather than a placeholder when there is no date', () => {
    expect(formatEventDay(null, UTC)).toBeNull();
    expect(formatEventDay('nope', UTC)).toBeNull();
  });
});

describe('formatEventTime', () => {
  it('shows a range when the end time is after the start', () => {
    expect(
      formatEventTime(
        event({
          id: 'a',
          event_date: '2026-09-13T18:00:00.000Z',
          end_time: '2026-09-13T21:00:00.000Z',
        }),
        UTC,
      ),
    ).toBe('6:00 PM to 9:00 PM');
  });

  it('shows only the start when the end is missing or not after it', () => {
    expect(formatEventTime(event({ id: 'a', event_date: '2026-09-13T18:00:00.000Z' }), UTC)).toBe(
      '6:00 PM',
    );
    expect(
      formatEventTime(
        event({
          id: 'b',
          event_date: '2026-09-13T18:00:00.000Z',
          end_time: '2026-09-13T18:00:00.000Z',
        }),
        UTC,
      ),
    ).toBe('6:00 PM');
  });

  it('returns null with no readable start', () => {
    expect(formatEventTime(event({ id: 'a', event_date: null }), UTC)).toBeNull();
  });
});

describe('describeEventPlace', () => {
  it('prefers venue, then location, then the virtual flag', () => {
    expect(
      describeEventPlace(event({ id: 'a', venue: 'Rivertown Hall', location: '5 Main St' })),
    ).toBe('Rivertown Hall');
    expect(describeEventPlace(event({ id: 'b', venue: '  ', location: '5 Main St' }))).toBe(
      '5 Main St',
    );
    expect(describeEventPlace(event({ id: 'c', is_virtual: true }))).toBe('Virtual');
    expect(describeEventPlace(event({ id: 'd' }))).toBeNull();
  });
});

describe('registrationOf', () => {
  it('reports the real registration count', () => {
    expect(registrationOf(event({ id: 'a', current_attendees: 12, max_capacity: 40 }))).toEqual({
      registered: 12,
      capacity: 40,
    });
  });

  it('reads an unset or zero capacity as "not set", never as full', () => {
    expect(registrationOf(event({ id: 'a', current_attendees: 3 })).capacity).toBeNull();
    expect(
      registrationOf(event({ id: 'b', current_attendees: 3, max_capacity: 0 })).capacity,
    ).toBeNull();
  });

  it('floors a missing or negative attendee count at zero', () => {
    expect(registrationOf(event({ id: 'a' })).registered).toBe(0);
    expect(registrationOf(event({ id: 'b', current_attendees: -4 })).registered).toBe(0);
  });
});
