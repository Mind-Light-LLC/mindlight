import { eventsApi } from '../../events';
import { formatEmptyState } from '../../assistantActionGuidance';
import type { AssistantActionHandler } from '../../assistantActionsTypes';
import { lazyEventEditHandlers } from './eventsVolunteers/lazyEdits';

function defaultEventStartIso(): string {
  return new Date(Date.now() + 7 * 86400000).toISOString();
}

/**
 * The only values `nonprofit_events_event_type_check` accepts on the live table.
 * Verified 2026-08-04 against prod; see the cell's schema attestation.
 */
const EVENT_TYPES = ['free', 'paid', 'donation_suggested'] as const;

/**
 * Resolve `event_type` to a value the check constraint permits.
 *
 * The intake collects a `type` AND a separate `ticketed` yes/no, which overlap:
 * the table models the distinction once, in `event_type`, so a ticketed event is
 * `paid`. Anything outside the constraint's vocabulary (the intake's retired
 * `community` option, or a value a caller invents) falls back to `free` rather
 * than reaching Postgres and failing the insert.
 */
function resolveEventType(payload: Record<string, unknown>): (typeof EVENT_TYPES)[number] {
  const raw = typeof payload.type === 'string' ? payload.type.trim() : '';
  if ((EVENT_TYPES as readonly string[]).includes(raw)) {
    return raw as (typeof EVENT_TYPES)[number];
  }
  return isTruthyFlag(payload.ticketed) ? 'paid' : 'free';
}

/** The intake sends `'yes'` / `'no'` strings; other callers send booleans. */
function isTruthyFlag(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.trim().toLowerCase() === 'yes';
  return false;
}

/** `max_capacity` is a Postgres integer; `budget` is numeric(12,2) in dollars. */
const MAX_CAPACITY = 2147483647;
const MAX_BUDGET_DOLLARS = 9999999999.99;

type EventExtras = { end_time?: string; max_capacity?: number; budget?: number };
/** `error` is set when a value was given but cannot be saved; `fields` is then empty. */
type ExtrasRead = { fields: EventExtras; error: string | null };

function trimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function isBlank(value: unknown): boolean {
  return value === undefined || value === null || (typeof value === 'string' && !value.trim());
}

function readCapacity(value: unknown): number | null {
  const text = trimmed(value).replace(/,/g, '');
  const n = typeof value === 'number' ? value : /^\d+$/.test(text) ? Number(text) : NaN;
  return Number.isInteger(n) && n >= 1 && n <= MAX_CAPACITY ? n : null;
}

/** Dollars, never cents. A planning figure: it moves no money. */
function readBudgetDollars(value: unknown): number | null {
  const text = trimmed(value).replace(/^\$/, '').replace(/,/g, '');
  const n = typeof value === 'number' ? value : /^\d+(\.\d+)?$/.test(text) ? Number(text) : NaN;
  if (!Number.isFinite(n) || n < 0 || n > MAX_BUDGET_DOLLARS) return null;
  return Math.round(n * 100) / 100;
}

/**
 * Reads the optional end time, capacity and budget. Mirrors the Edge executor
 * (`supabase/functions/phil/lib/eventCreateAction.ts`). A value that is present
 * but unreadable refuses the write instead of being dropped, so the saved row
 * never differs from the approved proposal without saying so.
 */
function readEventExtras(payload: Record<string, unknown>, startIso: string): ExtrasRead {
  const fields: EventExtras = {};
  if (!isBlank(payload.endsAt)) {
    const raw = trimmed(payload.endsAt);
    const endMs = Date.parse(raw);
    if (!raw || !Number.isFinite(endMs)) {
      return { fields: {}, error: 'The end time is not a date and time I can read.' };
    }
    const startMs = Date.parse(startIso);
    if (Number.isFinite(startMs) && endMs <= startMs) {
      return { fields: {}, error: 'The end time must be after the start time.' };
    }
    fields.end_time = raw;
  }
  if (!isBlank(payload.maxCapacity)) {
    const capacity = readCapacity(payload.maxCapacity);
    if (capacity === null) {
      return { fields: {}, error: 'The capacity must be a whole number of people, at least 1.' };
    }
    fields.max_capacity = capacity;
  }
  if (!isBlank(payload.budget)) {
    const budget = readBudgetDollars(payload.budget);
    if (budget === null) {
      return { fields: {}, error: 'The budget must be a dollar amount of zero or more.' };
    }
    fields.budget = budget;
  }
  return { fields, error: null };
}

const USD = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

/** The saved extras, in words, for the created card. Empty when none were set. */
function describeEventExtras(fields: EventExtras): string {
  const parts: string[] = [];
  if (fields.end_time) parts.push(`ends ${fields.end_time}`);
  if (fields.max_capacity !== undefined) parts.push(`capacity ${fields.max_capacity}`);
  if (fields.budget !== undefined) parts.push(`budget ${USD.format(fields.budget)}`);
  return parts.length ? ` Saved with ${parts.join(', ')}.` : '';
}

export const eventHandlers: Record<string, AssistantActionHandler> = {
  // Phil edits staged for approval (lam/tools/eventsVolunteers.ts); approved runs only.
  // Loaded on first use, so the edit code stays out of eager api.js.
  ...lazyEventEditHandlers,
  'event-create': async (payload, nonprofitId) => {
    const startsRaw =
      (typeof payload.startsAt === 'string' && payload.startsAt) ||
      (typeof payload.event_date === 'string' && payload.event_date) ||
      '';
    const eventDate = startsRaw || defaultEventStartIso();
    const extras = readEventExtras(payload, eventDate);
    if (extras.error !== null) {
      return { success: false, data: null, message: `Could not create the event: ${extras.error}` };
    }

    const body =
      typeof payload.description === 'string' && payload.description.trim()
        ? payload.description.trim()
        : '';
    const timing =
      typeof payload.timingNotes === 'string' && payload.timingNotes.trim()
        ? payload.timingNotes.trim()
        : '';
    const description =
      body || timing
        ? [body, timing ? `**Timing / constraints:**\n${timing}` : ''].filter(Boolean).join('\n\n')
        : null;

    // Every column here is verified present on `public.nonprofit_events`. There is no
    // `is_ticketed` column: the previous payload carried one, so PostgREST rejected the
    // insert and every approved event-create failed. Ticketing lives in `event_type`.
    const eventData = {
      nonprofit_id: nonprofitId,
      title: payload.name || 'Untitled Event',
      event_type: resolveEventType(payload),
      event_date: eventDate,
      location: payload.location || null,
      description,
      ...extras.fields,
      status: 'draft',
      // The table defaults both of these to true, which contradicts the draft this
      // handler reports creating. Set them explicitly so the row matches the claim.
      is_published: false,
      is_public: false,
    };
    const result = await eventsApi.create(eventData);
    return {
      success: !result.error,
      data: result.data,
      message: result.error
        ? `Could not create the event: ${result.error.message}`
        : `Event **"${eventData.title}"** created as a draft.${describeEventExtras(extras.fields)} Open **Events** to polish the public page, cover image, and exact schedule.`,
    };
  },

  'event-list': async (_payload, nonprofitId) => {
    const result = await eventsApi.list(nonprofitId);
    const items = result.data || [];
    if (result.error) {
      return {
        success: false,
        data: [],
        message: 'Could not retrieve events. Check your connection and try again.',
      };
    }
    if (items.length === 0) {
      return { success: true, data: [], message: formatEmptyState('events'), isEmpty: true };
    }
    const summary = items
      .slice(0, 5)
      .map((e) => `- **${e.title || 'Untitled'}** (${e.status || 'draft'})`)
      .join('\n');
    return {
      success: true,
      data: items,
      message: `Found **${items.length}** events:\n${summary}${items.length > 5 ? `\n- ...and ${items.length - 5} more` : ''}`,
    };
  },

  'event-list-rsvps': async (payload) => {
    if (!payload.eventId) {
      return {
        success: false,
        data: [],
        message: "Which event? Give me the event name and I'll look up RSVPs.",
      };
    }
    const result = await eventsApi.listRsvps(payload.eventId as string);
    const items = result.data || [];
    if (result.error) {
      return { success: false, data: [], message: 'Could not retrieve RSVPs.' };
    }
    if (items.length === 0) {
      return {
        success: true,
        data: [],
        isEmpty: true,
        message:
          'No RSVPs for this event yet.\n\n**To get people signed up:**\n1. Share the event link on your website and social media\n2. Send email invitations from the Events tab\n3. Enable ticketing to track registrations automatically',
      };
    }
    return { success: true, data: items, message: `**${items.length}** RSVPs for this event.` };
  },
};
