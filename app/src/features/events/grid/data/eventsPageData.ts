/**
 * What every card on the Events card page reads, and the pure folds that build it from
 * today's reads. Types and folds only, so face models and their tests never load React or
 * the network. `EventsPageDataProvider.tsx` fills it; `eventsPageFixture.ts` fakes it.
 */
import { auctionItemFromRecord } from '../../tabs/AuctionSubsection/auctionCatalogStorage';
import type { AuctionItem } from '../../tabs/AuctionSubsection/types';
import type { EventDisplayRecord } from '../../utils/eventDisplayUtils';

/** Where one read stands. A card draws loading, could not load (with retry), or its data. */
export interface EventsRead {
  state: 'loading' | 'failed' | 'ready';
  error: string | null;
}

export interface EventsPageReads {
  /** Events, RSVPs and tickets, which arrive together in the workspace payload. */
  workspace: EventsRead;
  ticketTypes: EventsRead;
  auction: EventsRead;
  /** Grant applications and milestones. It fails when either does. */
  grantDates: EventsRead;
  /** Fiscal periods, recurring expenses and vendor invoices. It fails when any does. */
  financeDates: EventsRead;
}

export type EventsRow = Record<string, unknown>;

export interface EventsPageEvent extends EventDisplayRecord {
  status?: string | null;
}

export interface EventsPageRsvp {
  eventId: string;
  status: string | null;
}

/** One seat. `paid` is a completed payment: a checkout still in flight has sold nothing. */
export interface EventsPageTicket {
  eventId: string;
  ticketTypeId: string | null;
  quantity: number;
  paid: boolean;
}

export interface EventsPageTicketType {
  id: string;
  name: string;
  price: number;
  quantityTotal: number | null;
  salesStartAt: string | null;
}

export interface EventsTicketTypes {
  /** The event these types belong to, so a face never shows another event's prices. */
  eventId: string;
  types: EventsPageTicketType[];
}

/** Each list is null when its read failed, which is not the same as holding no dates. */
export interface EventsCalendarRows {
  grantApplications: EventsRow[] | null;
  grantMilestones: EventsRow[] | null;
  fiscalPeriods: EventsRow[] | null;
  recurringExpenses: EventsRow[] | null;
  vendorInvoices: EventsRow[] | null;
}

export interface EventsPageData {
  nonprofitId: string;
  /** The organization's name and EIN, which Print and Collateral puts on what it prints. */
  letterhead: { name: string | null; ein: string | null };
  events: EventsPageEvent[];
  /** Null when the payload holds no RSVP list. An empty list means nobody answered. */
  rsvps: EventsPageRsvp[] | null;
  /** Null when the payload holds no ticket list. An empty list means none were issued. */
  tickets: EventsPageTicket[] | null;
  /** Volunteer shifts by event id. Null: the record holds no shifts yet (see the README). */
  volunteerShifts: Readonly<Record<string, { filled: number; total: number }>> | null;
  /** Null until read, when the read failed, and when there is no next event to read for. */
  ticketTypes: EventsTicketTypes | null;
  /** Every auction item the organization holds. Null until read and when the read failed. */
  auctionItems: AuctionItem[] | null;
  calendar: EventsCalendarRows;
  reads: EventsPageReads;
  retry: () => void;
}

const READY: EventsRead = { state: 'ready', error: null };
const LOADING: EventsRead = { state: 'loading', error: null };

/** One read's state from a loading flag and a message. A message wins. */
export function readOf(loading: boolean, error: string | null): EventsRead {
  if (error) return { state: 'failed', error };
  return loading ? LOADING : READY;
}

const isRow = (value: unknown): value is EventsRow =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
export const textOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() ? value.trim() : null;
const count = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
const rowsOf = (value: unknown): EventsRow[] | null =>
  Array.isArray(value) ? value.filter(isRow) : null;

/** Today's event rows, typed. A row with no id, title or date is not an event a card can name. */
export function eventRows(rows: unknown): EventsPageEvent[] {
  return (rowsOf(rows) ?? []).filter(
    (row): row is EventsRow & EventsPageEvent =>
      Boolean(textOf(row.id)) && typeof row.title === 'string' && Boolean(textOf(row.event_date)),
  );
}

export function rsvpRows(rows: unknown): EventsPageRsvp[] | null {
  return (
    rowsOf(rows)?.flatMap((row) => {
      const eventId = textOf(row.event_id);
      return eventId ? [{ eventId, status: textOf(row.status) }] : [];
    }) ?? null
  );
}

/** Tickets as the workspace hands them (seats, `eventId`) or as the table holds them. */
export function ticketRows(rows: unknown): EventsPageTicket[] | null {
  return (
    rowsOf(rows)?.flatMap((row) => {
      const eventId = textOf(row.eventId) ?? textOf(row.event_id);
      if (!eventId) return [];
      const raw = isRow(row.raw) ? row.raw : row;
      const status = textOf(row.paymentStatus) ?? textOf(row.payment_status);
      return [
        {
          eventId,
          ticketTypeId: textOf(raw.ticket_type_id),
          quantity: count(row.quantity) ?? 1,
          paid: status === 'completed',
        },
      ];
    }) ?? null
  );
}

/** Ticket types on sale, in the organizer's order. A type switched off is not on offer. */
export function ticketTypeRows(rows: EventsRow[]): EventsPageTicketType[] {
  return rows.flatMap((row) => {
    const id = textOf(row.id);
    const name = textOf(row.name);
    if (!id || !name || row.is_active === false) return [];
    const price = Number(row.price);
    return [
      {
        id,
        name,
        price: Number.isFinite(price) && price > 0 ? price : 0,
        quantityTotal: count(row.quantity_total),
        salesStartAt: textOf(row.sales_start_at),
      },
    ];
  });
}

const timeOf = (event: EventsPageEvent): number => new Date(event.event_date).getTime();

/** The soonest event that has not started, as the Overview tab picks it. */
export function nextEventOf(events: readonly EventsPageEvent[], now: Date): EventsPageEvent | null {
  const upcoming = events.filter((event) => timeOf(event) >= now.getTime());
  return upcoming.sort((a, b) => timeOf(a) - timeOf(b))[0] ?? null;
}

export const seatsOf = (event: EventsPageEvent): number | null => count(event.max_capacity);

/** RSVPs that still stand for an event: everyone who has not cancelled. */
export function goingCount(eventId: string, rsvps: readonly EventsPageRsvp[]): number {
  return rsvps.filter((rsvp) => rsvp.eventId === eventId && rsvp.status !== 'cancelled').length;
}

export function soldCount(
  eventId: string,
  tickets: readonly EventsPageTicket[],
  ticketTypeId?: string,
): number {
  return tickets
    .filter((ticket) => ticket.eventId === eventId && ticket.paid)
    .filter((ticket) => ticketTypeId === undefined || ticket.ticketTypeId === ticketTypeId)
    .reduce((sum, ticket) => sum + ticket.quantity, 0);
}

export interface SettledRows {
  /** Null when the read was refused, threw, or returned something that is not a list. */
  rows: EventsRow[] | null;
  error: string | null;
}

/** One `@api` list read, settled: its rows, or the reason there are none to trust. */
export function settledRows(result: PromiseSettledResult<unknown>): SettledRows {
  if (result.status === 'rejected') {
    return {
      rows: null,
      error: textOf((result.reason as Error | null)?.message) ?? 'Read failed.',
    };
  }
  const value = isRow(result.value) ? result.value : {};
  const failure = isRow(value.error) ? (textOf(value.error.message) ?? 'Read failed.') : null;
  const rows = failure ? null : rowsOf(value.data);
  return { rows, error: failure ?? (rows ? null : 'Read returned no list.') };
}

function readOfAll(settled: readonly SettledRows[]): EventsRead {
  return readOf(false, settled.find((one) => one.error)?.error ?? null);
}

export type OrganizationReads = Pick<EventsPageData, 'auctionItems' | 'calendar'> & {
  reads: Pick<EventsPageReads, 'auction' | 'grantDates' | 'financeDates'>;
};

/** The six organization reads, in the provider's order. Null while they load. */
export function organizationReads(settled: readonly SettledRows[] | null): OrganizationReads {
  const [auction, applications, milestones, periods, recurring, invoices] = settled ?? [];
  const reads = settled
    ? {
        auction: readOfAll([auction]),
        grantDates: readOfAll([applications, milestones]),
        financeDates: readOfAll([periods, recurring, invoices]),
      }
    : { auction: LOADING, grantDates: LOADING, financeDates: LOADING };
  return {
    auctionItems: auction?.rows?.map(auctionItemFromRecord) ?? null,
    calendar: {
      grantApplications: applications?.rows ?? null,
      grantMilestones: milestones?.rows ?? null,
      fiscalPeriods: periods?.rows ?? null,
      recurringExpenses: recurring?.rows ?? null,
      vendorInvoices: invoices?.rows ?? null,
    },
    reads,
  };
}
