import { describe, expect, it } from 'vitest';
import {
  eventRows,
  goingCount,
  nextEventOf,
  organizationReads,
  rsvpRows,
  settledRows,
  soldCount,
  ticketRows,
  ticketTypeRows,
} from './eventsPageData';
import { eventsPageFixture, FIXTURE_NOW, OPEN_HOUSE, SHOWCASE } from './eventsPageFixture';

const settled = (value: unknown) => settledRows({ status: 'fulfilled', value });
const refused = settled({ data: null, error: { message: 'permission denied' } });
const held = (...rows: Record<string, unknown>[]) => settled({ data: rows });

describe('the pure folds', () => {
  it('types rows and drops the ones a card could not name', () => {
    const benefit = { id: 'e1', title: 'Benefit', event_date: '2026-12-01T18:00:00' };
    expect(eventRows([benefit, { id: 'e2' }, null])).toEqual([benefit]);
    expect(eventRows(undefined)).toEqual([]);
    expect(rsvpRows([{ event_id: 'e1', status: 'committed' }, { status: 'committed' }])).toEqual([
      { eventId: 'e1', status: 'committed' },
    ]);
    const types = ticketTypeRows([
      { id: 't1', name: 'General', price: '150', quantity_total: 120, sales_start_at: null },
      { id: 't2', name: 'Retired', price: 10, is_active: false },
    ]);
    expect(types).toEqual([
      { id: 't1', name: 'General', price: 150, quantityTotal: 120, salesStartAt: null },
    ]);
  });

  it('reads a ticket as the workspace hands it and as the table holds it', () => {
    const seat = { eventId: 'e1', paymentStatus: 'completed', raw: { ticket_type_id: 't1' } };
    const row = { event_id: 'e1', payment_status: 'pending', quantity: 2, ticket_type_id: 't2' };
    expect(ticketRows([seat, row, {}])).toEqual([
      { eventId: 'e1', ticketTypeId: 't1', quantity: 1, paid: true },
      { eventId: 'e1', ticketTypeId: 't2', quantity: 2, paid: false },
    ]);
    // A list that is not there is null, never an empty list.
    expect(rsvpRows(undefined)).toBeNull();
    expect(ticketRows('nothing')).toBeNull();
    expect(rsvpRows([])).toEqual([]);
  });

  it('counts only what stands: RSVPs not cancelled, seats paid for', () => {
    const { events, rsvps, tickets } = eventsPageFixture();
    expect(nextEventOf(events, FIXTURE_NOW)?.id).toBe(SHOWCASE);
    expect(nextEventOf(events, new Date(2027, 0, 1))).toBeNull();
    expect(goingCount(SHOWCASE, rsvps ?? [])).toBe(3);
    expect(soldCount(OPEN_HOUSE, tickets ?? [])).toBe(2);
    expect(soldCount(OPEN_HOUSE, tickets ?? [], 'type-general')).toBe(0);
    expect(soldCount('e1', [{ eventId: 'e1', ticketTypeId: null, quantity: 4, paid: false }])).toBe(
      0,
    );
  });

  it('tells a read that failed from one that came back empty', () => {
    expect(held()).toEqual({ rows: [], error: null });
    expect(refused).toEqual({ rows: null, error: 'permission denied' });
    expect(settled({ data: null }).error).toBe('Read returned no list.');
    expect(settledRows({ status: 'rejected', reason: new Error('offline') }).error).toBe('offline');
  });

  it('fails grant dates when either grant read fails, and leaves the other reads alone', () => {
    expect(organizationReads(null).reads.auction.state).toBe('loading');
    const lot = { id: 'a1', title: 'Cruise', status: 'Draft' };
    const folded = organizationReads([held(lot), held(), refused, held(), held(), held()]);
    expect(folded.reads).toEqual({
      auction: { state: 'ready', error: null },
      grantDates: { state: 'failed', error: 'permission denied' },
      financeDates: { state: 'ready', error: null },
    });
    expect(folded.auctionItems?.[0]).toMatchObject({
      id: 'a1',
      status: 'Draft',
      eventId: 'unlinked',
    });
    expect(folded.calendar.grantApplications).toEqual([]);
    expect(folded.calendar.grantMilestones).toBeNull();
  });
});
