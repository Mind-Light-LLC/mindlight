import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * `event-create` is a governed `commits_on_approve` write: the user taps Approve and
 * this handler is what actually inserts the row. Until 2026-08-04 it sent an
 * `is_ticketed` column that does not exist on `public.nonprofit_events`, so PostgREST
 * rejected the insert and EVERY approved event-create failed. The intake also offered
 * an `event_type` of `community`, which violates `nonprofit_events_event_type_check`.
 *
 * These tests pin the insert payload against the live table's real shape. The column
 * list and the check-constraint vocabulary are verified in this cell's
 * schema-attestation.md; if the table changes, that attestation and these tests move
 * together.
 */

const state: {
  payload: Record<string, unknown> | null;
  error: { message: string } | null;
} = { payload: null, error: null };

vi.mock('../../events', () => ({
  eventsApi: {
    create: async (eventData: Record<string, unknown>) => {
      state.payload = eventData;
      return { data: state.error ? null : { id: 'evt-1' }, error: state.error };
    },
  },
}));

vi.mock('../../assistantActionGuidance', () => ({
  formatEmptyState: () => 'empty',
}));

import { eventHandlers } from './events';

const handler = eventHandlers['event-create'];

/** Exactly the columns `nonprofit_events_event_type_check` permits. */
const ALLOWED_EVENT_TYPES = ['free', 'paid', 'donation_suggested'];

beforeEach(() => {
  state.payload = null;
  state.error = null;
});

describe('event-create insert payload', () => {
  it('never sends is_ticketed, which is not a column on nonprofit_events', async () => {
    await handler({ name: 'Winter Meals', ticketed: 'yes' }, 'np-1');
    expect(state.payload).not.toBeNull();
    expect(state.payload).not.toHaveProperty('is_ticketed');
  });

  it('sends only columns that exist on the live table', async () => {
    await handler(
      {
        name: 'Winter Meals',
        location: 'Harbor Room',
        startsAt: '2026-12-12T18:00:00-08:00',
        endsAt: '2026-12-12T21:00:00-08:00',
        maxCapacity: 120,
        budget: 5000,
      },
      'np-1',
    );
    // Verified present on public.nonprofit_events 2026-08-04 (see schema-attestation.md).
    const liveColumns = [
      'nonprofit_id',
      'title',
      'event_type',
      'event_date',
      'location',
      'description',
      'status',
      'is_published',
      'is_public',
      // Verified present on the live table 2026-12-09 (information_schema.columns).
      'end_time',
      'max_capacity',
      'budget',
    ];
    for (const key of Object.keys(state.payload ?? {})) {
      expect(liveColumns).toContain(key);
    }
  });

  it.each([
    ['free', 'free'],
    ['paid', 'paid'],
    ['donation_suggested', 'donation_suggested'],
    // The retired intake option, and anything else a caller invents.
    ['community', 'free'],
    ['', 'free'],
  ])('maps event type %s to the permitted value %s', async (input, expected) => {
    await handler({ name: 'E', type: input }, 'np-1');
    expect(state.payload?.event_type).toBe(expected);
  });

  it('always emits an event_type the check constraint accepts', async () => {
    await handler({ name: 'E', type: 'not-a-real-type' }, 'np-1');
    expect(ALLOWED_EVENT_TYPES).toContain(state.payload?.event_type);
  });

  it('treats a ticketed event with no explicit type as paid', async () => {
    await handler({ name: 'E', ticketed: 'yes' }, 'np-1');
    expect(state.payload?.event_type).toBe('paid');
  });

  it('lets an explicit type win over the redundant ticketed flag', async () => {
    await handler({ name: 'E', type: 'donation_suggested', ticketed: 'yes' }, 'np-1');
    expect(state.payload?.event_type).toBe('donation_suggested');
  });

  it('creates the row unpublished, matching the draft it reports', async () => {
    // The table defaults both columns to true, so omitting them published the event
    // while the handler's own message called it a draft.
    await handler({ name: 'E' }, 'np-1');
    expect(state.payload?.is_published).toBe(false);
    expect(state.payload?.is_public).toBe(false);
    expect(state.payload?.status).toBe('draft');
  });

  it('surfaces an insert failure rather than reporting success', async () => {
    state.error = { message: 'boom' };
    const result = await handler({ name: 'E' }, 'np-1');
    expect(result.success).toBe(false);
    expect(result.message).toContain('boom');
  });
});

describe('event-create end time, capacity and budget', () => {
  const START = '2026-12-12T18:00:00-08:00';
  const END = '2026-12-12T21:00:00-08:00';
  const full = {
    name: 'Winter Gala',
    startsAt: START,
    endsAt: END,
    maxCapacity: 120,
    budget: 5000,
  };

  it('saves end_time, max_capacity and budget in dollars on approve', async () => {
    const result = await handler(full, 'np-1');
    expect(result.success).toBe(true);
    expect(state.payload).toMatchObject({
      event_date: START,
      end_time: END,
      max_capacity: 120,
      budget: 5000,
      status: 'draft',
    });
  });

  it('states what was saved in the created card message', async () => {
    const result = await handler(full, 'np-1');
    expect(result.message).toContain(`ends ${END}`);
    expect(result.message).toContain('capacity 120');
    expect(result.message).toContain('budget $5,000.00');
  });

  it('accepts values an approver edited on the card as text', async () => {
    await handler({ ...full, maxCapacity: '1,200', budget: '$2,500.50' }, 'np-1');
    expect(state.payload?.max_capacity).toBe(1200);
    expect(state.payload?.budget).toBe(2500.5);
  });

  it('omits fields that were not given, so the table defaults hold', async () => {
    const result = await handler({ name: 'Gala', endsAt: '', budget: null }, 'np-1');
    for (const key of ['end_time', 'max_capacity', 'budget']) {
      expect(state.payload).not.toHaveProperty(key);
    }
    expect(result.message).not.toContain('Saved with');
  });

  it.each([
    ['an end before the start', { endsAt: '2026-12-12T17:00:00-08:00' }, 'after the start'],
    ['an unreadable end', { endsAt: 'late evening' }, 'end time'],
    ['a capacity range', { maxCapacity: '60 to 120' }, 'whole number'],
    ['a zero capacity', { maxCapacity: 0 }, 'at least 1'],
    ['a negative budget', { budget: -10 }, 'zero or more'],
    ['a budget in words', { budget: 'five thousand' }, 'dollar amount'],
  ])('refuses %s instead of dropping the value', async (_label, patch, words) => {
    const result = await handler({ ...full, ...patch }, 'np-1');
    expect(result.success).toBe(false);
    expect(result.message).toContain(words);
    expect(state.payload).toBeNull();
  });
});
