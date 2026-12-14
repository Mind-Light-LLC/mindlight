/**
 * Phil tool declarations: Events and volunteers. One `PhilToolDecl` per tool; see `types.ts`.
 *
 * The six tools after the create tools (area cell PHIL-EDIT-EVENTS-VOLUNTEERS)
 * stage a change a person can already make by hand. Each edit carries a
 * `change` spec (the from -> to card and its tenant-scoped current-value read),
 * a governed surface write the client handler executes after approval
 * (`src/api/domains/assistantActions/handlers/eventsVolunteers/`), and its
 * capability (`eventsVolunteers/capabilities.ts`). The F3 fields: staff may stage
 * them (`stageTier: 4`, the same floor as the hand-edit pages), `gate.level`
 * equals `surface.level`, and `keywords` are the task words a request uses.
 *
 * Not here, on purpose: event reschedule or cancel and volunteer opportunity
 * edits (UI product gaps); RSVP check-in and logging volunteer hours (row-level
 * security lets staff do neither by hand; see the cell's schema attestation).
 * No `any`, no em dashes.
 */

import { card, type PhilToolDecl } from './types.ts';
import {
  auctionItemAdd,
  auctionItemArchive,
  auctionItemUpdate,
  eventTicketCheckIn,
  setEventPublicVisibility,
  volunteerAttendanceSet,
} from './eventsVolunteers/capabilities.ts';
import {
  archiveState,
  auctionDollars,
  auctionStatus,
  eventVisibility,
  plainText,
  ticketCheckIn,
  volunteerAttendance,
} from './eventsVolunteers/format.ts';

const EVENTS = 'events';
const LOT = 'Everything else on the lot stays the same.';

// prettier-ignore
export const EVENT_VOLUNTEER_TOOLS: readonly PhilToolDecl[] = [
  { name: 'draft_volunteer_confirmation', card: card('Draft Volunteer Confirmation', 'programs', 'programs', 'draft'), pillars: ['programs'] },
  { name: 'volunteer-opportunity-create', card: card('Create Volunteer Opportunity', 'events', 'events', 'form'), pillars: ['events', 'programs'], keywords: ['volunteer', 'opportunity', 'shift', 'food drive', 'signup'] },
  { name: 'event-create', card: card('Create Event', 'events', 'events', 'form'), pillars: ['events'] },
  {
    name: 'set_event_public_visibility',
    card: card('Update Event Visibility', 'events', 'events', 'form'),
    pillars: ['events'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'events', level: 'confirm' },
    keywords: ['public', 'private', 'visibility', 'hide', 'unhide', 'public page', 'off our public', 'only our team'],
    capability: setEventPublicVisibility,
    // confirm: this changes what the public can see.
    surface: { surfaceId: EVENTS, level: 'confirm', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'is_public', label: 'Who can see the event', format: eventVisibility }],
      unchanged: 'The event itself stays the same.',
      current: { table: 'nonprofit_events', idArg: 'event_id', columns: { is_public: 'is_public' } },
    },
  },
  {
    name: 'event_ticket_check_in',
    card: card('Check In Guest', 'events', 'events', 'form'),
    pillars: ['events'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'events', level: 'approve' },
    keywords: ['check in', 'checked in', 'check-in', 'arrived', 'ticket', 'guest', 'door', 'undo the check'],
    capability: eventTicketCheckIn,
    surface: { surfaceId: EVENTS, level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'checked_in', label: 'Check-in', format: ticketCheckIn }],
      unchanged: 'The ticket and its payment stay the same.',
      current: { table: 'event_tickets', idArg: 'ticket_id', columns: { checked_in: 'check_in_status' } },
    },
  },
  {
    name: 'volunteer_attendance_set',
    card: card('Update Volunteer Attendance', 'events', 'events', 'form'),
    // The router sends any "volunteer" request to programs, so both pillars offer it.
    pillars: ['events', 'programs'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'volunteers', level: 'approve' },
    keywords: ['attended', 'attendance', 'no show', 'did not show', 'showed up', 'show up', 'shift', 'volunteer'],
    capability: volunteerAttendanceSet,
    surface: { surfaceId: 'volunteers', level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'status', label: 'Attendance', format: volunteerAttendance }],
      unchanged: 'The signup and the opportunity stay the same.',
      current: { table: 'volunteer_signups', idArg: 'signup_id', columns: { status: 'status' } },
    },
  },
  {
    name: 'auction_item_update',
    card: card('Update Auction Item', 'events', 'events', 'form'),
    pillars: ['events'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'events', level: 'approve' },
    keywords: ['starting bid', 'bid', 'fair market value', 'worth', 'donated by', 'donor', 'rename', 'bid sheet', 'lot', 'auction'],
    capability: auctionItemUpdate,
    surface: { surfaceId: EVENTS, level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [
        { key: 'title', label: 'Name', format: plainText },
        { key: 'status', label: 'Listing', format: auctionStatus },
        { key: 'starting_bid', label: 'Starting bid', format: auctionDollars },
        { key: 'fair_market_value', label: 'Fair market value', format: auctionDollars },
        { key: 'donor_name', label: 'Donated by', format: plainText },
      ],
      unchanged: LOT,
      current: {
        table: 'event_auction_items',
        idArg: 'item_id',
        columns: {
          title: 'title', status: 'status', starting_bid: 'starting_bid',
          fair_market_value: 'fair_market_value', donor_name: 'donor_name',
        },
      },
    },
  },
  {
    name: 'auction_item_add',
    card: card('Add Auction Item', 'events', 'events', 'form'),
    pillars: ['events'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'events', level: 'approve' },
    keywords: ['auction', 'lot', 'donated', 'catalog', 'auction item'],
    capability: auctionItemAdd,
    surface: { surfaceId: EVENTS, level: 'approve', executor: 'assistant_action' },
  },
  {
    name: 'auction_item_archive',
    card: card('Archive Auction Item', 'events', 'events', 'form'),
    pillars: ['events'],
    offered: true,
    stageTier: 4,
    gate: { feature: 'events', level: 'approve' },
    keywords: ['remove', 'take', 'out of the auction', 'archive', 'pull', 'lot', 'auction'],
    capability: auctionItemArchive,
    surface: { surfaceId: EVENTS, level: 'approve', executor: 'assistant_action' },
    change: {
      fields: [{ key: 'archived', label: 'Lot', format: archiveState }],
      unchanged: 'The lot is kept on record; nothing is deleted.',
      current: { table: 'event_auction_items', idArg: 'item_id', columns: { archived: 'deleted_at' } },
    },
  },
];
