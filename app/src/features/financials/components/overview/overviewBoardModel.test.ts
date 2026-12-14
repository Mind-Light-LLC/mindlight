import { describe, expect, it } from 'vitest';
import { buildCodingQueueModel, buildObligationsModel } from './overviewBoardModel';

describe('overviewBoardModel · buildObligationsModel', () => {
  const asOf = new Date('2026-10-15T12:00:00Z');

  it('builds operating, restricted spend-down, and quarter-end board pack obligations when burn and restricted funds exist', () => {
    const model = buildObligationsModel({
      monthlyBurn: 38_400,
      unrestrictedCash: 184_200,
      restrictedCash: 25_000,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [{ id: 'f1', name: 'Measure H youth grant', type: 'temporarily', balance: 25_000 }],
      asOf,
    });

    expect(model.dueIn30DaysCount).toBe(2);
    expect(model.totalCount).toBe(3);

    expect(model.rows[0]?.key).toBe('operating');
    expect(model.rows[0]?.monthShort).toBe('NOV');
    expect(model.rows[0]?.dayNumber).toBe('1');
    expect(model.rows[0]?.title).toContain('$38,400');
    expect(model.rows[0]?.detail).toContain('Covered 4.8 times over.');
    expect(model.rows[0]?.statusLabel).toBe('Covered');

    expect(model.rows[1]?.key).toBe('restricted-spenddown');
    expect(model.rows[1]?.title).toContain('Measure H youth grant');
    expect(model.rows[1]?.title).toContain('$25,000 held');
    expect(model.rows[1]?.philPrompt).toMatch(/Measure H youth grant/);

    expect(model.rows[2]?.key).toBe('board-pack');
    expect(model.rows[2]?.monthShort).toBe('DEC');
    expect(model.rows[2]?.dayNumber).toBe('31');
    expect(model.rows[2]?.title).toBe('Q4 board pack');
  });

  it('flags operating cycle as amber with a Phil prompt when unrestricted cash does not cover one month of burn', () => {
    const model = buildObligationsModel({
      monthlyBurn: 40_000,
      unrestrictedCash: 20_000,
      restrictedCash: 0,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [],
      asOf: new Date('2026-02-10T00:00:00Z'),
    });

    expect(model.rows[0]?.tone).toBe('amber');
    expect(model.rows[0]?.statusLabel).toBeUndefined();
    expect(model.rows[0]?.philPrompt).toBeTruthy();
    expect(model.rows[1]?.title).toBe('Q1 board pack');
  });

  it('withholds coverage ratio when balances are not yet known', () => {
    const model = buildObligationsModel({
      monthlyBurn: 10_000,
      unrestrictedCash: 0,
      restrictedCash: 0,
      balancesKnown: false,
      hasExpenseHistory: true,
      asOf: new Date('2026-05-01T00:00:00Z'),
    });

    expect(model.rows[0]?.detail).toMatch(/once cash balances are recorded/i);
    expect(model.rows[1]?.title).toBe('Q2 board pack');
  });
});

describe('overviewBoardModel · restricted-fund filter (substring trap: "unrestricted" contains "restricted")', () => {
  const asOf = new Date('2026-10-15T12:00:00Z');

  it('an unrestricted-only org (the DB and AddFundForm default) gets no donor-restricted spend-down row', () => {
    const model = buildObligationsModel({
      monthlyBurn: 8_000,
      unrestrictedCash: 41_200,
      restrictedCash: 0,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [{ id: 'f1', name: 'General Operating', type: 'unrestricted', balance: 41_200 }],
      asOf,
    });

    expect(model.rows.some((r) => r.key === 'restricted-spenddown')).toBe(false);
    expect(model.dueIn30DaysCount).toBe(1);
    expect(model.totalCount).toBe(2);
    expect(model.rows[0]?.key).toBe('operating');
    expect(model.rows[1]?.key).toBe('board-pack');
  });

  it('does not mislabel or inflate the restricted total when unrestricted funds sit beside restricted ones', () => {
    const model = buildObligationsModel({
      monthlyBurn: 8_000,
      unrestrictedCash: 41_200,
      restrictedCash: 0,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [
        { id: 'f1', name: 'General Operating', type: 'unrestricted', balance: 41_200 },
        { id: 'f2', name: 'Youth Grant', type: 'temporarily', balance: 10_000 },
      ],
      asOf,
    });

    const restrictedRow = model.rows.find((r) => r.key === 'restricted-spenddown');
    expect(restrictedRow).toBeDefined();
    expect(restrictedRow?.title).toContain('Youth Grant');
    expect(restrictedRow?.title).toContain('$10,000 held');
    expect(restrictedRow?.title).not.toContain('General Operating');
    expect(restrictedRow?.detail).toContain('Donor-restricted balance.');
    expect(restrictedRow?.detail).not.toMatch(/across 2 funds/);
    expect(model.dueIn30DaysCount).toBe(2);
  });

  it('still counts permanently restricted funds as donor-restricted', () => {
    const model = buildObligationsModel({
      monthlyBurn: 0,
      unrestrictedCash: 0,
      restrictedCash: 0,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [{ id: 'f1', name: 'Endowment', type: 'permanently', balance: 100_000 }],
      asOf,
    });

    const restrictedRow = model.rows.find((r) => r.key === 'restricted-spenddown');
    expect(restrictedRow).toBeDefined();
    expect(restrictedRow?.title).toContain('Endowment');
    expect(restrictedRow?.title).toContain('$100,000 held');
  });

  it('still matches extended restricted strings such as "temporarily_restricted"', () => {
    const model = buildObligationsModel({
      monthlyBurn: 0,
      unrestrictedCash: 0,
      restrictedCash: 0,
      balancesKnown: true,
      hasExpenseHistory: true,
      funds: [{ id: 'f1', name: 'Measure H', type: 'temporarily_restricted', balance: 5_000 }],
      asOf,
    });

    const restrictedRow = model.rows.find((r) => r.key === 'restricted-spenddown');
    expect(restrictedRow).toBeDefined();
    expect(restrictedRow?.title).toContain('$5,000 held');
  });
});

describe('overviewBoardModel · buildCodingQueueModel', () => {
  it('counts uncoded expenses, matched expenses, and captures the first addressable uncoded row for Phil', () => {
    const queue = buildCodingQueueModel([
      {
        id: 'tx-inc',
        transaction_type: 'income',
        amount: 5000,
      },
      {
        id: 'tx-1',
        transaction_type: 'expense',
        amount: 420,
        description: 'Cloud hosting',
        vendor_name: 'AWS',
      },
      {
        id: 'tx-2',
        transaction_type: 'expense',
        amount: '180.50',
        program_id: 'prog-1',
        category: 'Supplies',
        match_kind: 'vendor_invoice',
      },
      {
        id: 'tx-3',
        transaction_type: 'expense',
        amount: 300,
        program_id: 'prog-1',
        // Missing category -> still needs attention
      },
    ]);

    expect(queue.totalExpenseCount).toBe(3);
    expect(queue.uncodedCount).toBe(2);
    expect(queue.uncodedAmountUsd).toBe(720);
    expect(queue.matchedCount).toBe(1);
    expect(queue.matchedAmountUsd).toBeCloseTo(180.5);
    expect(queue.firstUncoded).toEqual({
      id: 'tx-1',
      description: 'Cloud hosting',
      vendorName: 'AWS',
    });
  });

  it('returns zero counts when there are no expense transactions', () => {
    const queue = buildCodingQueueModel([]);
    expect(queue.totalExpenseCount).toBe(0);
    expect(queue.uncodedCount).toBe(0);
    expect(queue.matchedCount).toBe(0);
    expect(queue.firstUncoded).toBeNull();
  });
});
