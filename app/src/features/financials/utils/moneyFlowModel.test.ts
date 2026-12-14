import { describe, expect, it } from 'vitest';

import {
  buildMoneyFlow,
  HELD_KEY,
  PRIOR_BALANCE_KEY,
  type MoneyFlowInflow,
  type MoneyFlowOutflow,
} from './moneyFlowModel';

const gift = (over: Partial<MoneyFlowInflow> = {}): MoneyFlowInflow => ({
  channelKey: 'individual',
  channelLabel: 'Individual giving',
  restriction: 'unrestricted',
  amountUsd: 100,
  ...over,
});

const spend = (over: Partial<MoneyFlowOutflow> = {}): MoneyFlowOutflow => ({
  restriction: 'unrestricted',
  fn: 'program',
  amountUsd: 100,
  ...over,
});

const inflowOf = (model: ReturnType<typeof buildMoneyFlow>, fundKey: string) =>
  model.links.filter((l) => l.toKey === fundKey).reduce((s, l) => s + l.amountUsd, 0);

const outflowOf = (model: ReturnType<typeof buildMoneyFlow>, fundKey: string) =>
  model.links.filter((l) => l.fromKey === fundKey).reduce((s, l) => s + l.amountUsd, 0);

describe('buildMoneyFlow states (DR-006)', () => {
  it('is not-connected when nothing was read, never empty', () => {
    const model = buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: false });
    expect(model.state).toBe('not-connected');
  });

  it('is empty only when the sources are wired and answered nothing', () => {
    const model = buildMoneyFlow({ inflows: [], outflows: [], balancesKnown: true });
    expect(model.state).toBe('empty');
  });

  it('is error when a read failed, distinct from both', () => {
    const model = buildMoneyFlow({
      inflows: [gift()],
      outflows: [],
      balancesKnown: true,
      readFailed: true,
    });
    expect(model.state).toBe('error');
    expect(model.sources).toHaveLength(0);
  });

  it('never renders a band for money it does not have', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ amountUsd: 0 }), gift({ amountUsd: Number.NaN }), gift({ amountUsd: -50 })],
      outflows: [],
      balancesKnown: true,
    });
    expect(model.state).toBe('empty');
  });
});

describe('conservation', () => {
  it('balances every fund exactly, so one scale governs the whole diagram', () => {
    const model = buildMoneyFlow({
      inflows: [
        gift({
          channelKey: 'grants',
          channelLabel: 'Grants',
          restriction: 'restricted',
          amountUsd: 412,
        }),
        gift({ restriction: 'restricted', amountUsd: 46 }),
        gift({ amountUsd: 140 }),
        gift({ channelKey: 'events', channelLabel: 'Events', amountUsd: 54 }),
      ],
      outflows: [
        spend({ restriction: 'restricted', amountUsd: 371 }),
        spend({ amountUsd: 50 }),
        spend({ fn: 'management', amountUsd: 98 }),
      ],
      balancesKnown: true,
    });

    for (const fund of model.funds) {
      expect(inflowOf(model, fund.key)).toBeCloseTo(outflowOf(model, fund.key), 6);
      expect(fund.amountUsd).toBeCloseTo(inflowOf(model, fund.key), 6);
    }
  });

  it('books an unspent surplus as held, which is a real answer and not a gap', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ amountUsd: 500 })],
      outflows: [spend({ amountUsd: 200 })],
      balancesKnown: true,
    });

    expect(model.totals.heldUsd).toBeCloseTo(300, 6);
    expect(model.uses.find((u) => u.key === HELD_KEY)?.amountUsd).toBeCloseTo(300, 6);
    expect(model.uses.find((u) => u.key === HELD_KEY)?.synthetic).toBe(true);
  });

  it('books an overspend as drawn from a prior balance, entering as a source', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ amountUsd: 200 })],
      outflows: [spend({ amountUsd: 500 })],
      balancesKnown: true,
    });

    expect(model.totals.priorBalanceUsd).toBeCloseTo(300, 6);
    const prior = model.sources.find((s) => s.key === PRIOR_BALANCE_KEY);
    expect(prior?.amountUsd).toBeCloseTo(300, 6);
    expect(prior?.synthetic).toBe(true);
    // Synthetic money never leads the column.
    expect(model.sources.at(-1)?.key).toBe(PRIOR_BALANCE_KEY);
  });

  it('balances funds independently, so a surplus in one does not mask a draw in another', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ restriction: 'restricted', amountUsd: 500 })],
      outflows: [spend({ restriction: 'unrestricted', amountUsd: 300 })],
      balancesKnown: true,
    });

    // Restricted took in 500 and spent nothing; unrestricted spent 300 it never
    // received. Netting these to 200 would claim restricted money paid for
    // unrestricted work, which is the error the middle column exists to prevent.
    expect(model.totals.heldUsd).toBeCloseTo(500, 6);
    expect(model.totals.priorBalanceUsd).toBeCloseTo(300, 6);
    for (const fund of model.funds) {
      expect(inflowOf(model, fund.key)).toBeCloseTo(outflowOf(model, fund.key), 6);
    }
  });
});

describe('composite keys', () => {
  it('survives a channel key containing the separator character', () => {
    // A space-separated composite key silently mis-split "donor advised fund"
    // into channel "donor" and restriction "advised".
    const model = buildMoneyFlow({
      inflows: [
        gift({
          channelKey: 'donor advised fund',
          channelLabel: 'DAF',
          restriction: 'restricted',
          amountUsd: 90,
        }),
      ],
      outflows: [],
      balancesKnown: true,
    });

    expect(model.sources).toHaveLength(1);
    expect(model.sources[0].key).toBe('donor advised fund');
    expect(model.sources[0].amountUsd).toBeCloseTo(90, 6);
    expect(model.funds.map((f) => f.key)).toEqual(['restricted']);
  });

  it('keeps one channel separate across the restrictions it lands in', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ amountUsd: 60 }), gift({ restriction: 'restricted', amountUsd: 40 })],
      outflows: [],
      balancesKnown: true,
    });

    expect(model.sources).toHaveLength(1);
    expect(model.sources[0].amountUsd).toBeCloseTo(100, 6);
    // One channel, two ribbons, because restriction is a property of the gift.
    const fromChannel = model.links.filter((l) => l.fromKey === 'individual');
    expect(fromChannel).toHaveLength(2);
    expect(fromChannel.map((l) => l.toKey).sort()).toEqual(['restricted', 'unrestricted']);
  });
});

describe('ordering', () => {
  it('stacks funds and uses in their fixed order, never by size', () => {
    const model = buildMoneyFlow({
      inflows: [
        gift({ restriction: 'board_designated', amountUsd: 900 }),
        gift({ restriction: 'unrestricted', amountUsd: 10 }),
      ],
      outflows: [
        spend({ fn: 'fundraising', amountUsd: 500 }),
        spend({ fn: 'program', amountUsd: 5 }),
      ],
      balancesKnown: true,
    });

    expect(model.funds.map((f) => f.key)).toEqual(['unrestricted', 'board_designated']);
    const realUses = model.uses.filter((u) => !u.synthetic).map((u) => u.key);
    expect(realUses).toEqual(['program', 'fundraising']);
  });

  it('omits a restriction class nothing touched', () => {
    const model = buildMoneyFlow({
      inflows: [gift({ amountUsd: 100 })],
      outflows: [],
      balancesKnown: true,
    });
    expect(model.funds.map((f) => f.key)).toEqual(['unrestricted']);
  });
});
