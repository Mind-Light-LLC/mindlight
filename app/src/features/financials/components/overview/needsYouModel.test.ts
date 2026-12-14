import { describe, expect, it } from 'vitest';

import { buildNeedsYou } from './needsYouModel';

/**
 * The doors beside the money flow are counted by the readiness rules, so what
 * these pin is the translation: which facts become items, in what order, with
 * which door, and that nothing is invented when there is nothing to do.
 */

const asOf = new Date('2026-09-14T12:00:00Z');
const daysAgo = (n: number) => new Date(asOf.getTime() - n * 24 * 60 * 60 * 1000).toISOString();

const uncoded = { transaction_type: 'expense' };
const coded = { transaction_type: 'expense', program_id: 'p1', category: 'Rent' };
const gift = (n: number, thanked = false) => ({
  status: 'completed',
  created_at: daysAgo(n),
  thanked_at: thanked ? daysAgo(n - 1) : null,
});

describe('buildNeedsYou', () => {
  it('lists nothing when balances are known, spend is coded and gifts are thanked', () => {
    const model = buildNeedsYou({
      transactions: [coded],
      gifts: [gift(3, true)],
      balancesKnown: true,
      asOf,
    });
    expect(model.items).toEqual([]);
    expect(model.openCount).toBe(0);
  });

  it('puts the balances door first, because the headline card is blank until it is done', () => {
    const model = buildNeedsYou({
      transactions: [uncoded],
      gifts: [gift(2)],
      balancesKnown: false,
      canOpenDonors: true,
      asOf,
    });
    expect(model.items.map((i) => i.key)).toEqual(['balances', 'coding', 'thanks']);
    expect(model.items[0].door).toBe('funds');
  });

  it('counts the coding backlog by the inbox rule and sends it to the inbox', () => {
    const model = buildNeedsYou({
      transactions: [uncoded, uncoded, coded, { transaction_type: 'income' }],
      balancesKnown: true,
      asOf,
    });
    expect(model.items).toHaveLength(1);
    expect(model.items[0]).toMatchObject({ key: 'coding', count: 2, door: 'inbox' });
    expect(model.items[0].title).toBe('Code 2 transactions');
  });

  it('singularises a count of one', () => {
    const model = buildNeedsYou({ transactions: [uncoded], balancesKnown: true, asOf });
    expect(model.items[0].title).toBe('Code 1 transaction');
  });

  it('counts only recent completed gifts with no thank-you on record', () => {
    const model = buildNeedsYou({
      gifts: [gift(2), gift(10, true), gift(45), { status: 'refunded', created_at: daysAgo(1) }],
      balancesKnown: true,
      canOpenDonors: true,
      asOf,
    });
    expect(model.items).toHaveLength(1);
    expect(model.items[0]).toMatchObject({ key: 'thanks', count: 1, door: 'donors' });
    expect(model.items[0].title).toBe('Thank 1 recent gift');
  });

  it('drops the thank-you item when the host cannot open Donors, rather than listing a dead door', () => {
    const model = buildNeedsYou({
      gifts: [gift(2)],
      balancesKnown: true,
      canOpenDonors: false,
      asOf,
    });
    expect(model.items).toEqual([]);
  });

  it('sums the pill from every item, counting the balances door once', () => {
    const model = buildNeedsYou({
      transactions: [uncoded, uncoded, uncoded],
      gifts: [gift(1), gift(2)],
      balancesKnown: false,
      canOpenDonors: true,
      asOf,
    });
    expect(model.openCount).toBe(1 + 3 + 2);
  });
});
