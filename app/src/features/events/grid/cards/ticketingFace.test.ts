import { describe, expect, it } from 'vitest';
import type { StencilView } from '@features/widgets';
import { readOf } from '../data/eventsPageData';
import {
  eventsPageFixture,
  FIXTURE_NOW,
  paidSeats,
  SHOWCASE,
  ZINE_NIGHT,
} from '../data/eventsPageFixture';
import {
  FREE_ADMISSION,
  NOTHING_SOLD,
  SALES_MISSING,
  ticketingFace,
  ticketingFigureModel,
  TYPES_FAILED,
  TYPES_LOADING,
} from './ticketingFace';

const FULL_LARGE: StencilView = {
  size: { colSpan: 2, rowSpan: 2 },
  sizeClass: 'large',
  visibility: 'full',
};
const SUMMARY_LARGE: StencilView = { ...FULL_LARGE, visibility: 'summary' };

type Size = Parameters<typeof ticketingFace>[1];
const face = (overrides = {}, size: Size = 'wide', now = FIXTURE_NOW) =>
  ticketingFace(eventsPageFixture(overrides), size, now);
const ready = (...args: Parameters<typeof face>) => {
  const model = face(...args);
  if (model.state !== 'ready') throw new Error(`expected ready, got ${model.state}`);
  return model;
};
const typesRead = (loading: boolean, error: string | null) => ({
  reads: { ...eventsPageFixture().reads, ticketTypes: readOf(loading, error) },
});

describe('ticketingFace', () => {
  it('says no tickets are sold yet, never a bare zero', () => {
    expect(ready()).toMatchObject({
      eventId: SHOWCASE,
      figure: null,
      headline: NOTHING_SOLD,
      line: 'General $150, Student $40, Patron table $1,200. 160 seats in all.',
      salesNote: 'Sales open today',
      rows: [],
    });
  });

  it('shows what is sold of the seats there are, and each type at tall', () => {
    const tickets = [
      ...paidSeats(SHOWCASE, 'type-general', 12),
      ...paidSeats(SHOWCASE, 'type-table', 2),
    ];
    const model = ready({ tickets }, 'tall');
    expect(model.figure).toEqual({ value: 14, unit: 'of 160 sold' });
    expect(model.headline).toBe('14 of 160 sold');
    expect(model.rows).toEqual([
      { id: 'type-general', label: 'General $150', sold: '12 of 120 sold' },
      { id: 'type-student', label: 'Student $40', sold: 'None sold yet' },
      { id: 'type-table', label: 'Patron table $1,200', sold: '2 sold, no seat limit set' },
    ]);
  });

  it('says ticket sales are not available when the ticket list is not held', () => {
    const model = ready({ tickets: null }, 'tall');
    expect(model).toMatchObject({ figure: null, headline: SALES_MISSING });
    expect(model.rows.map((row) => row.sold)).toEqual([null, null, null]);
  });

  it('never shows prices it could not read, or prices another event has', () => {
    expect(ready(typesRead(true, null)).line).toBe(`${TYPES_LOADING} 160 seats in all.`);
    expect(ready(typesRead(false, 'denied')).line).toBe(`${TYPES_FAILED} 160 seats in all.`);
    const types = eventsPageFixture().ticketTypes?.types ?? [];
    const other = ready({ ticketTypes: { eventId: ZINE_NIGHT, types } });
    expect(other).toMatchObject({ line: `${TYPES_LOADING} 160 seats in all.`, salesNote: null });
  });

  it('with no ticket types, uses the event price, or calls the event free admission', () => {
    const priced = ready({ ticketTypes: { eventId: SHOWCASE, types: [] } });
    expect(priced).toMatchObject({
      line: 'General $150. 160 seats in all.',
      headline: NOTHING_SOLD,
    });
    const free = { ticketTypes: { eventId: ZINE_NIGHT, types: [] } };
    expect(ready(free, 'wide', new Date(2026, 11, 2, 9))).toMatchObject({
      eventId: ZINE_NIGHT,
      figure: null,
      headline: FREE_ADMISSION,
      line: 'No seat limit set.',
    });
  });

  it('says when sales open, from the ticket types', () => {
    expect(ready({}, 'wide', new Date(2026, 10, 10, 9)).salesNote).toBe('Sales open Nov 16');
    expect(ready({}, 'wide', new Date(2026, 10, 20, 9)).salesNote).toBe('On sale');
  });

  it('is loading, failed or empty before it is ready', () => {
    const reads = eventsPageFixture().reads;
    expect(face({ reads: { ...reads, workspace: readOf(true, null) } })).toEqual({
      state: 'loading',
    });
    expect(face({ reads: { ...reads, workspace: readOf(false, 'offline') } }).state).toBe('failed');
    expect(face({ events: [] }).state).toBe('empty');
  });
});

describe('ticketingFigureModel', () => {
  it('maps missing sales, free admission, confirmed zeros, sold counts, and summary visibility', () => {
    const missing = ticketingFigureModel(face({ tickets: null }, 'large'), FULL_LARGE);
    expect(missing.value).toEqual({ display: 'Not available', unit: 'ticket sales' });
    expect(missing.status).toEqual({ label: 'Sales unavailable', tone: 'warn' });

    const free = ticketingFigureModel(
      face({ ticketTypes: { eventId: ZINE_NIGHT, types: [] } }, 'large', new Date(2026, 11, 2, 9)),
      FULL_LARGE,
    );
    expect(free.value).toEqual({ display: 'Free', unit: 'admission' });
    expect(free.status).toEqual({ label: FREE_ADMISSION, tone: 'quiet' });

    const zeroSold = ticketingFigureModel(face({}, 'large'), FULL_LARGE);
    expect(zeroSold.value).toEqual({ display: '0', unit: 'tickets sold', zero: true });
    expect(zeroSold.status).toEqual({ label: 'Sales open today', tone: 'ok' });

    const tickets = paidSeats(SHOWCASE, 'type-general', 14);
    const sold = ticketingFigureModel(face({ tickets }, 'large'), FULL_LARGE);
    expect(sold.value).toEqual({ display: '14', unit: 'of 160 sold' });
    expect(sold.line).toContain('Spring Apprentice Showcase and Benefit');

    const summary = ticketingFigureModel(face({ tickets }, 'large'), SUMMARY_LARGE);
    expect(summary.line).toBe('14 of 160 sold. Totals only.');
    expect(summary.line).not.toContain('Spring Apprentice Showcase');
    expect(summary.line).not.toContain('Patron table');
  });
});
