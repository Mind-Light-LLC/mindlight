/**
 * @vitest-environment node
 *
 * These cases used to render the composer hook under jsdom. Importing that
 * hook pulls AlertDialog and framer-motion, and jsdom grows until the worker
 * dies. The behavior lives in eventCreatorModel, which has no React.
 */
import { describe, expect, it } from 'vitest';

import {
  buildEventSubmitPayload,
  matchEventKindId,
  missingEventDraftFields,
  normalizeInitialEventData,
} from './eventCreatorModel';

describe('Phil prefill normalization', () => {
  it('splits an ISO timestamp into the date and time fields', () => {
    const eventData = normalizeInitialEventData({
      title: 'Gala',
      event_date: '2026-08-02T18:00:00',
    });
    expect(eventData.event_date).toBe('2026-08-02');
    expect(eventData.start_time).toBe('18:00');
  });

  it('keeps a bare date as-is', () => {
    const eventData = normalizeInitialEventData({ event_date: '2026-08-02' });
    expect(eventData.event_date).toBe('2026-08-02');
    expect(eventData.start_time).toBe('');
  });

  it('lets an explicit start_time win over one inside the timestamp', () => {
    const eventData = normalizeInitialEventData({
      event_date: '2026-08-02T18:00:00',
      start_time: '19:30',
    });
    expect(eventData.start_time).toBe('19:30');
  });

  it('accepts the aliases Phil actually uses', () => {
    const eventData = normalizeInitialEventData({
      name: 'Spring Auction',
      date: '2026-04-11',
      startTime: '17:00',
      endTime: '21:00',
      price: 75,
      capacity: 120,
      summary: 'An evening of bidding.',
      venueName: 'Fox Theatre',
    });
    expect(eventData.title).toBe('Spring Auction');
    expect(eventData.event_date).toBe('2026-04-11');
    expect(eventData.start_time).toBe('17:00');
    expect(eventData.end_time).toBe('21:00');
    expect(eventData.description).toBe('An evening of bidding.');
    expect(eventData.venue).toBe('Fox Theatre');
  });

  it('turns numeric price and capacity into the strings the inputs need', () => {
    const eventData = normalizeInitialEventData({ ticket_price: 50, max_capacity: 200 });
    expect(eventData.ticket_price).toBe('50');
    expect(eventData.max_capacity).toBe('200');
  });

  it('lights the matching kind chip, by id or by label', () => {
    expect(matchEventKindId('gala')).toBe('gala');
    expect(matchEventKindId('Volunteer Day')).toBe('volunteer');
    expect(matchEventKindId('GALA')).toBe('gala');
  });

  it('lights no chip for a kind the composer does not offer', () => {
    expect(matchEventKindId('benefit brunch')).toBeNull();
  });

  it('defaults an absent visibility to public and in person', () => {
    const eventData = normalizeInitialEventData({ title: 'Meetup' });
    expect(eventData.is_public).toBe(true);
    expect(eventData.is_virtual).toBe(false);
  });

  it('respects an explicit private or virtual flag', () => {
    const eventData = normalizeInitialEventData({ is_public: false, is_virtual: true });
    expect(eventData.is_public).toBe(false);
    expect(eventData.is_virtual).toBe(true);
  });

  it('drops coordinates that are not numbers', () => {
    const eventData = normalizeInitialEventData({
      latitude: 'unknown' as unknown as number,
      longitude: null,
    });
    expect(eventData.latitude).toBeNull();
    expect(eventData.longitude).toBeNull();
  });
});

describe('readiness', () => {
  it('an empty composer cannot be submitted, and says what is missing', () => {
    const eventData = normalizeInitialEventData({});
    const missing = missingEventDraftFields(eventData);
    expect(missing.length).toBeGreaterThan(0);
  });

  it('a complete in-person draft is submittable', () => {
    const eventData = normalizeInitialEventData({
      title: 'Annual Gala',
      event_date: '2026-08-02T18:00:00',
      location: '660 Peachtree St NE, Atlanta, GA',
    });
    expect(missingEventDraftFields(eventData)).toEqual([]);
  });

  it('a virtual event needs a link, not an address', () => {
    const withoutLink = normalizeInitialEventData({
      title: 'Town Hall',
      event_date: '2026-08-02T18:00:00',
      is_virtual: true,
    });
    expect(missingEventDraftFields(withoutLink).length).toBeGreaterThan(0);

    const withLink = normalizeInitialEventData({
      title: 'Town Hall',
      event_date: '2026-08-02T18:00:00',
      is_virtual: true,
      virtual_link: 'https://zoom.us/j/123',
    });
    expect(missingEventDraftFields(withLink)).toEqual([]);
  });

  it('puts the kind on the submit payload so Events can open the cart', () => {
    const eventData = normalizeInitialEventData({
      kind: 'gala',
      title: 'Annual Gala',
      event_date: '2026-09-13T18:00:00',
      location: '660 Peachtree St NE, Atlanta, GA',
    });
    const payload = buildEventSubmitPayload({
      eventData,
      kindId: matchEventKindId('gala'),
      ticketTypes: [],
      activeFeatures: [],
    });
    expect(payload.kind).toBe('gala');
    expect(payload.event_metadata.kind).toBe('gala');
  });
});
