import { describe, expect, it } from 'vitest';
import { buildBoardMoneyPack } from './boardMoneyPackModel';

const asOf = '2026-07-09T12:00:00.000Z';
const period = {
  start: '2026-04-10T00:00:00.000Z',
  end: '2026-07-09T23:59:59.000Z',
};

describe('buildBoardMoneyPack', () => {
  it('returns empty-honest pack with no data', () => {
    const pack = buildBoardMoneyPack({ period, asOf });
    expect(pack.moneyIn).toBe(0);
    expect(pack.moneyOut).toBe(0);
    expect(pack.incompleteness.length).toBeGreaterThan(0);
  });

  it('sums income/expense and flags uncoded', () => {
    const pack = buildBoardMoneyPack({
      period,
      asOf,
      transactions: [
        {
          transaction_type: 'income',
          amount: 1000,
          transaction_date: '2026-05-01',
          fund_type: 'unrestricted',
        },
        {
          transaction_type: 'expense',
          amount: 200,
          transaction_date: '2026-05-02',
          program_id: 'p1',
          category: 'food',
        },
        {
          transaction_type: 'expense',
          amount: 50,
          transaction_date: '2026-05-03',
          program_id: null,
          category: null,
        },
      ],
      donations: [
        {
          status: 'completed',
          amount: 100,
          created_at: '2026-06-01T00:00:00.000Z',
          fund_type: 'temporarily_restricted',
        },
      ],
      programNames: { p1: 'Senior Delivery' },
    });
    expect(pack.moneyIn).toBe(1100);
    expect(pack.moneyOut).toBe(250);
    expect(pack.restricted).toBe(100);
    expect(pack.unrestricted).toBe(1000);
    expect(pack.topPrograms[0]?.name).toBe('Senior Delivery');
    expect(pack.uncodedExpenseCount).toBe(1);
    expect(pack.incompleteness.some((n) => n.includes('need program'))).toBe(true);
    expect(pack.citations.some((c) => c.id === 'money_in' && c.recordCount === 2)).toBe(true);
    expect(pack.citations.some((c) => c.id === 'money_out' && c.value === 250)).toBe(true);
  });
});
