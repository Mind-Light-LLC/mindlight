/**
 * A whole Events page of data with nothing read, for tests and the preview page. Every read
 * is ready and volunteer shifts are absent, as they are in the record today. Dates carry no
 * zone, so they read the same in any time zone. Pure; every call is a fresh copy.
 */
import type { AuctionItem } from '../../tabs/AuctionSubsection/types';
import {
  readOf,
  type EventsPageData,
  type EventsPageRsvp,
  type EventsPageTicket,
  type EventsPageTicketType,
} from './eventsPageData';

/** The moment the fixture is read at: the morning of 16 November 2026. */
export const FIXTURE_NOW = new Date(2026, 10, 16, 9, 0);

export const SHOWCASE = 'event-showcase';
export const ZINE_NIGHT = 'event-zine';
export const OPEN_HOUSE = 'event-open-house';

const rsvps = (eventId: string, status: string, times: number): EventsPageRsvp[] =>
  Array.from({ length: times }, () => ({ eventId, status }));

/** Paid seats for an event, for tests that need something sold. */
export const paidSeats = (
  eventId: string,
  ticketTypeId: string | null,
  times: number,
): EventsPageTicket[] =>
  Array.from({ length: times }, () => ({ eventId, ticketTypeId, quantity: 1, paid: true }));

const ticketType = (
  id: string,
  name: string,
  price: number,
  quantityTotal: number | null,
  salesStartAt: string | null = null,
): EventsPageTicketType => ({ id, name, price, quantityTotal, salesStartAt });

const LOT = { value: '400', startingBid: '150', donor: 'A donor', image: '' };
const lot = (id: string, title: string, status: string, eventId = 'unlinked'): AuctionItem => ({
  ...LOT,
  id,
  title,
  status,
  eventId,
});

export function eventsPageFixture(overrides: Partial<EventsPageData> = {}): EventsPageData {
  const ready = readOf(false, null);
  return {
    nonprofitId: 'org-fixture',
    letterhead: { name: 'Harbor Civic Arts', ein: '95-0000000' },
    events: [
      {
        id: SHOWCASE,
        title: 'Spring Apprentice Showcase and Benefit',
        event_date: '2026-12-01T18:00:00',
        venue: 'Warner Grand Annex Theater',
        max_capacity: 160,
        ticket_price: 150,
        event_type: 'paid',
      },
      {
        id: ZINE_NIGHT,
        title: 'Portside Youth Zine and Literacy Night',
        event_date: '2026-12-14T17:30:00',
        venue: 'Harbor Branch Library',
        max_capacity: null,
        event_type: 'free',
      },
      {
        id: OPEN_HOUSE,
        title: 'Fall Open House',
        event_date: '2026-10-10T11:00:00',
        venue: 'Harbor Civic Arts Studio',
        max_capacity: 80,
        event_type: 'free',
      },
    ],
    rsvps: [
      ...rsvps(SHOWCASE, 'committed', 3),
      ...rsvps(SHOWCASE, 'cancelled', 1),
      ...rsvps(OPEN_HOUSE, 'checked_in', 41),
      ...rsvps(OPEN_HOUSE, 'committed', 9),
    ],
    tickets: paidSeats(OPEN_HOUSE, null, 2),
    volunteerShifts: null,
    ticketTypes: {
      eventId: SHOWCASE,
      types: [
        ticketType('type-general', 'General', 150, 120, '2026-11-16T08:00:00'),
        ticketType('type-student', 'Student', 40, 20),
        ticketType('type-table', 'Patron table', 1200, null),
      ],
    },
    auctionItems: [
      lot('lot-1', 'Harbor sunset cruise', 'Draft'),
      lot('lot-2', 'Signed stage poster', 'Draft', SHOWCASE),
      lot('lot-3', 'Dinner for four', 'Active', SHOWCASE),
      lot('lot-4', 'Studio pottery set', 'Active', SHOWCASE),
      lot('lot-5', 'Season pass', 'Sold', OPEN_HOUSE),
    ],
    calendar: {
      grantApplications: [
        {
          id: 'app-weingart',
          status: 'in_progress',
          grant_opportunity: { funder_name: 'Weingart Foundation', deadline: '2026-12-12' },
        },
      ],
      grantMilestones: [
        { id: 'ms-cac', title: 'California Arts Council report due', due_date: '2026-12-27' },
      ],
      fiscalPeriods: [],
      recurringExpenses: [],
      vendorInvoices: [{ id: 'inv-1', vendor_name: 'Stage Rentals', due_date: '2026-12-05' }],
    },
    reads: {
      workspace: ready,
      ticketTypes: ready,
      auction: ready,
      grantDates: ready,
      financeDates: ready,
    },
    retry: () => undefined,
    ...overrides,
  };
}
