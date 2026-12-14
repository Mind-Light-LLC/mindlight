/**
 * Events and volunteers edit capabilities (area cell PHIL-EDIT-EVENTS-VOLUNTEERS,
 * 2026-11-25).
 *
 * Phil may STAGE a change a person can already make by hand on the Events and
 * Volunteers pages. Every capability here is staged for approval and never
 * executed on the Edge: the handler is a fail-closed stub. The work-item bridge
 * marks the staged action `assistant_action` (the surface executor) and the
 * write runs in `src/api/domains/assistantActions/handlers/eventsVolunteers/`
 * only after a named approver approves the work item. Each client handler
 * re-reads the row scoped to the caller's org and refuses a stale approval.
 *
 *   set_event_public_visibility  `nonprofit_events.is_public`
 *   auction_item_add             a new `event_auction_items` row (a Draft lot)
 *   auction_item_update          title, values, donor and listing state of a lot
 *   auction_item_archive         sets `deleted_at` (archive, never a hard delete)
 *   event_ticket_check_in        `event_tickets.check_in_status`
 *   volunteer_attendance_set     `volunteer_signups.status` (attended / no-show)
 *
 * Every column and CHECK vocabulary is verified live in this cell's
 * schema-attestation.md. No cross-runtime import. No `any`. No em dashes.
 */

import type { Capability, CapabilityHandler } from '../../../world-model/registry/types.ts';

/** `event_auction_items_status_check`, minus Sold (a sale is recorded on the night). */
export const AUCTION_EDIT_STATUSES = ['Draft', 'Active'] as const;

/** `volunteer_signups_status_check` values staff may set; `withdrawn` is the volunteer's own. */
export const VOLUNTEER_ATTENDANCE_STATUSES = ['attended', 'no_show', 'committed'] as const;

const stagedOnly: CapabilityHandler = (_args, _ctx) =>
  Promise.resolve({
    ok: false,
    error:
      'This events or volunteers change is staged for approval only. The write runs ' +
      'through the assistantActions handler after a person approves it; it is not ' +
      'executable from the Edge capability path.',
  });

const CONFIRMED = { type: 'object' as const, description: 'Confirmation of the change.' };
const NEEDS_AUTH = { requiresAuth: true };
const NO_DELETE = 'Nothing is ever deleted: a lot leaves the catalog by archiving.';

export const setEventPublicVisibility: Capability = {
  name: 'set_event_public_visibility',
  description:
    'Use when a workspace user asks to make one of their events public or private: ' +
    '"hide the spring gala from the public", "make the open house public", "take the ' +
    'volunteer dinner off our public page". Stages the change for approval and shows ' +
    'the current setting. The event id comes from list_recent_events. Does not ' +
    'reschedule, cancel or publish a draft event.',
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      event_id: { type: 'string', description: 'The event id.' },
      is_public: {
        type: 'boolean',
        description: 'true shows the event to the public; false keeps it to your team.',
      },
    },
    required: ['event_id', 'is_public'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['events', 'edit', 'visibility'],
};

const LOT_FIELDS = {
  fair_market_value: { type: 'number', description: 'Fair market value in US dollars.' },
  starting_bid: { type: 'number', description: 'Opening bid in US dollars.' },
  donor_name: { type: 'string', description: 'Who donated the item.' },
} as const;

export const auctionItemAdd: Capability = {
  name: 'auction_item_add',
  description:
    'Use when a workspace user asks to add an item to their auction catalog: "add a ' +
    'weekend cabin stay to the auction, worth 800", "log the signed jersey Tom donated ' +
    'for the gala auction". Stages a new Draft lot for approval. Optionally link it to ' +
    'one event by id from list_recent_events.',
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      title: { type: 'string', description: 'Short name of the lot.' },
      ...LOT_FIELDS,
      event_id: { type: 'string', description: 'Optional event the lot is offered at.' },
    },
    required: ['title'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['events', 'auction', 'create'],
};

export const auctionItemUpdate: Capability = {
  name: 'auction_item_update',
  description:
    'Use when a workspace user asks to change an auction lot already in their catalog: ' +
    '"raise the starting bid on the cabin stay to 300", "rename the jersey lot", "list ' +
    'the wine basket on the bid sheet". Stages the change for approval and shows what ' +
    'each field changes from and to. Pass ONLY the fields that change. ' +
    NO_DELETE,
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      item_id: { type: 'string', description: 'The auction item id.' },
      title: { type: 'string', description: 'Short name of the lot.' },
      ...LOT_FIELDS,
      status: {
        type: 'string',
        enum: [...AUCTION_EDIT_STATUSES],
        description: 'Draft keeps it in the catalog; Active lists it on the bid sheet.',
      },
    },
    required: ['item_id'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['events', 'auction', 'edit'],
};

export const auctionItemArchive: Capability = {
  name: 'auction_item_archive',
  description:
    'Use when a workspace user asks to remove an auction lot: "take the cabin stay out ' +
    'of the auction", "remove the signed jersey lot". Stages archiving the lot for ' +
    'approval; archived lots leave the catalog and are kept on record. To change a lot ' +
    'instead, use auction_item_update. ' +
    NO_DELETE,
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      item_id: { type: 'string', description: 'The auction item id.' },
      archived: { type: 'boolean', description: 'Always true: archive this lot.' },
    },
    required: ['item_id', 'archived'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['events', 'auction', 'archive'],
};

export const eventTicketCheckIn: Capability = {
  name: 'event_ticket_check_in',
  description:
    'Use when a workspace user asks to check a ticket holder in at an event, or undo a ' +
    'check-in: "check in Maria Lopez at the gala", "mark ticket A7 as arrived", "undo ' +
    'the check-in for Sam". Stages the change for approval. The ticket id comes from ' +
    "the event's ticket list.",
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      ticket_id: { type: 'string', description: 'The event ticket id.' },
      checked_in: {
        type: 'boolean',
        description: 'true checks the guest in; false removes the check-in.',
      },
    },
    required: ['ticket_id', 'checked_in'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['events', 'attendance', 'edit'],
};

export const volunteerAttendanceSet: Capability = {
  name: 'volunteer_attendance_set',
  description:
    'Use when a workspace user asks to record whether a volunteer showed up for a ' +
    'shift they signed up for: "mark Sam as attended for Saturday\'s food drive", ' +
    '"Priya did not show up to the cleanup", "undo the no-show for Ana". Stages the ' +
    'change for approval. The signup id comes from list_volunteers.',
  access: 'write',
  scope: 'workspace',
  domain: 'events',
  input: {
    type: 'object',
    properties: {
      signup_id: { type: 'string', description: 'The volunteer signup id.' },
      status: {
        type: 'string',
        enum: [...VOLUNTEER_ATTENDANCE_STATUSES],
        description: 'attended, no_show (did not come), or committed (undo, back to signed up).',
      },
    },
    required: ['signup_id', 'status'],
  },
  output: CONFIRMED,
  preconditions: NEEDS_AUTH,
  handler: stagedOnly,
  tags: ['volunteers', 'attendance', 'edit'],
};
