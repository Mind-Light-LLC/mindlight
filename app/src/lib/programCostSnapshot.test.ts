import { describe, expect, it } from 'vitest';
import { computeProgramCostSnapshot } from './programCostSnapshot';

describe('computeProgramCostSnapshot', () => {
  const now = new Date('2026-06-01T12:00:00.000Z');

  it('buckets tagged program_area vs unallocated', () => {
    const txs = [
      {
        transaction_type: 'expense',
        transaction_date: '2026-05-15',
        amount: 400,
        program_area: 'Youth mentorship',
      },
      {
        transaction_type: 'expense',
        transaction_date: '2026-05-16',
        amount: 600,
        program_area: null,
        category: 'Rent',
      },
    ];
    const s = computeProgramCostSnapshot(txs, 90, now);
    expect(s?.totalExpenseUsd).toBe(1000);
    expect(s?.programDirectUsd).toBe(400);
    expect(s?.unallocatedUsd).toBe(600);
    expect(s?.unallocatedPctOfExpense).toBe(60);
    expect(s?.expenseTransactionCount).toBe(2);
    const unalloc = s!.byProgramBucket.find((b) => b.label.startsWith('Unallocated'));
    expect(unalloc?.totalUsd).toBe(600);
  });

  it('ignores income rows', () => {
    const txs = [
      {
        transaction_type: 'expense',
        transaction_date: '2026-05-02',
        amount: 50,
      },
      { transaction_type: 'income', transaction_date: '2026-05-02', amount: 500 },
    ];
    const s = computeProgramCostSnapshot(txs, 90, now);
    expect(s?.totalExpenseUsd).toBe(50);
    expect(s?.expenseTransactionCount).toBe(1);
  });
});
