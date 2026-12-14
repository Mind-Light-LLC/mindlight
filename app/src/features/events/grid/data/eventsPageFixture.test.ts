import { describe, expect, it } from 'vitest';
import { eventsPageFixture, paidSeats, SHOWCASE } from './eventsPageFixture';

describe('eventsPageFixture', () => {
  it('is a fresh, fully read page on every call, and takes overrides', () => {
    const page = eventsPageFixture();
    expect(eventsPageFixture().events).not.toBe(page.events);
    expect(Object.values(page.reads).every((read) => read.state === 'ready')).toBe(true);
    expect(page.volunteerShifts).toBeNull();
    expect(page.ticketTypes?.eventId).toBe(SHOWCASE);
    expect(eventsPageFixture({ rsvps: null }).rsvps).toBeNull();
    expect(paidSeats(SHOWCASE, 'type-general', 2)).toHaveLength(2);
  });
});
