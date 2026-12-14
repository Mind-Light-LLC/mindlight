/**
 * Ticket tiers, on the way from the composer's string-shaped drafts to rows.
 *
 * The coercion is where the money bugs live: an empty capacity that becomes 0
 * instead of "uncapped" silently sells out an event at zero seats, and a
 * dropped seats_per_ticket turns a table of ten into a single head.
 */
import { describe, expect, it } from 'vitest';

import { TICKET_TYPE_PRESETS, toTicketTypeRows, type DraftTicketType } from './eventPresets';

const draft = (over: Partial<DraftTicketType> = {}): DraftTicketType => ({
  name: 'General Admission',
  price: '150',
  fair_market_value: '60',
  quantity_total: '',
  seats_per_ticket: '1',
  ...over,
});

describe('toTicketTypeRows', () => {
  it('reads an empty capacity as uncapped, never as zero', () => {
    // `Number('') === 0`, which would be a tier nobody can buy.
    const [row] = toTicketTypeRows([draft({ quantity_total: '' })]);
    expect(row.quantity_total).toBeNull();
  });

  it('keeps a real capacity', () => {
    const [row] = toTicketTypeRows([draft({ quantity_total: '40' })]);
    expect(row.quantity_total).toBe(40);
  });

  it('never lets seats_per_ticket fall to zero', () => {
    // A table admitting zero people would pass a NOT NULL check and be wrong.
    for (const value of ['', '0', 'abc']) {
      const [row] = toTicketTypeRows([draft({ seats_per_ticket: value })]);
      expect(row.seats_per_ticket, `seats from ${JSON.stringify(value)}`).toBe(1);
    }
    const [table] = toTicketTypeRows([draft({ seats_per_ticket: '10' })]);
    expect(table.seats_per_ticket).toBe(10);
  });

  it('coerces money to numbers and defaults blanks to zero', () => {
    const [row] = toTicketTypeRows([draft({ price: '2500', fair_market_value: '' })]);
    expect(row.price).toBe(2500);
    expect(row.fair_market_value).toBe(0);
  });

  it('drops a tier the organizer added and left unnamed', () => {
    // Better than failing the whole save on one stray empty card.
    const rows = toTicketTypeRows([draft(), draft({ name: '   ' }), draft({ name: 'VIP' })]);
    expect(rows.map((r) => r.name)).toEqual(['General Admission', 'VIP']);
  });

  it('trims names, because the unique index compares them trimmed', () => {
    const [row] = toTicketTypeRows([draft({ name: '  VIP  ' })]);
    expect(row.name).toBe('VIP');
  });

  it('returns nothing for no tiers', () => {
    expect(toTicketTypeRows([])).toEqual([]);
  });
});

describe('ticket type presets', () => {
  it('every preset produces a row the DB constraints accept', () => {
    const rows = toTicketTypeRows(TICKET_TYPE_PRESETS.map((p) => ({ ...p.draft })));
    expect(rows).toHaveLength(TICKET_TYPE_PRESETS.length);
    for (const row of rows) {
      expect(String(row.name).trim().length).toBeGreaterThan(0); // length(btrim(name)) > 0
      expect(Number(row.price)).toBeGreaterThanOrEqual(0); // price >= 0
      expect(Number(row.fair_market_value)).toBeGreaterThanOrEqual(0); // fmv >= 0
      expect(Number(row.seats_per_ticket)).toBeGreaterThan(0); // seats_per_ticket > 0
      if (row.quantity_total !== null) {
        expect(Number(row.quantity_total)).toBeGreaterThan(0); // quantity_total > 0
      }
    }
  });

  it('preset names are distinct, so adding all of them cannot collide', () => {
    // The DB has a unique index on (event_id, lower(btrim(name))).
    const names = TICKET_TYPE_PRESETS.map((p) => p.name.trim().toLowerCase());
    expect(new Set(names).size).toBe(names.length);
  });

  it('the table and sponsor tiers admit more than one person', () => {
    for (const id of ['table', 'sponsor']) {
      const preset = TICKET_TYPE_PRESETS.find((p) => p.id === id);
      expect(Number(preset?.draft.seats_per_ticket), `${id} seats`).toBeGreaterThan(1);
    }
  });

  it('deductible is price minus value received, floored at zero', () => {
    // Mirrors the generated column: GREATEST(price - fair_market_value, 0).
    const deductible = (p: string, fmv: string) => Math.max(Number(p) - Number(fmv), 0);
    expect(deductible('150', '60')).toBe(90);
    expect(deductible('25', '60')).toBe(0);
    expect(deductible('100', '0')).toBe(100);
  });
});
