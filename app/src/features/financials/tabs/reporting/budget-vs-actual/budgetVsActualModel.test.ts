import { describe, expect, it } from 'vitest';
import { budgetPeriod, buildBudgetVsActual, type BudgetRecord } from './budgetVsActualModel';

const budget: BudgetRecord = {
  id: 'b1',
  name: 'FY2026 operating budget',
  status: 'active',
  fiscalYear: 2026,
  periodStart: '2026-01-01',
  periodEnd: '2026-12-31',
  totalAmount: 30000,
};
const programs = [
  { id: 'p1', name: 'Meals' },
  { id: 'p2', name: 'Youth' },
  { id: 'p3', name: 'Garden' },
];
const lines = [
  { id: 'l1', programId: 'p1', category: null, plannedAmount: 20000 },
  { id: 'l2', programId: 'p2', category: null, plannedAmount: 8000 },
  { id: 'l3', programId: null, category: 'Admin', plannedAmount: 2000 },
];
const transactions = [
  {
    id: 't1',
    transaction_type: 'expense',
    amount: -5000,
    program_id: 'p1',
    transaction_date: '2026-03-04',
  },
  {
    id: 't2',
    transaction_type: 'payroll',
    amount: 7000,
    program_id: 'p1',
    transaction_date: '2026-06-30T23:00:00Z',
  },
  {
    id: 't3',
    transaction_type: 'bill',
    amount: 9000,
    program_id: 'p2',
    transaction_date: '2026-02-01',
  },
  {
    id: 't4',
    transaction_type: 'expense',
    amount: 400,
    program_id: null,
    transaction_date: '2026-05-05',
  },
  {
    id: 't5',
    transaction_type: 'expense',
    amount: 999,
    program_id: 'p1',
    transaction_date: '2025-12-31',
  },
  {
    id: 't6',
    transaction_type: 'income',
    amount: 50000,
    program_id: 'p1',
    transaction_date: '2026-04-01',
  },
  {
    id: 't7',
    transaction_type: 'expense',
    amount: 150,
    program_id: 'p9',
    transaction_date: '2026-04-02',
  },
];

describe('budgetPeriod', () => {
  it('takes the budget dates first, then the fiscal year, then says it used the calendar year', () => {
    expect(budgetPeriod(budget)).toEqual({
      start: '2026-01-01',
      end: '2026-12-31',
      label: '2026-01-01 to 2026-12-31',
      basis: 'budget-dates',
    });
    expect(budgetPeriod({ ...budget, periodStart: null }, 7)).toEqual({
      start: '2025-07-01',
      end: '2026-06-30',
      label: 'Fiscal year 2026',
      basis: 'fiscal-year',
    });
    expect(budgetPeriod({ ...budget, periodStart: null }, 1)).toMatchObject({
      start: '2026-01-01',
      end: '2026-12-31',
      basis: 'fiscal-year',
    });
    expect(
      budgetPeriod({ ...budget, periodStart: null, fiscalYear: null }, 1, new Date('2026-09-17')),
    ).toEqual({
      start: '2026-01-01',
      end: '2026-12-31',
      label: 'Calendar year 2026',
      basis: 'calendar-year',
    });
  });
});

describe('buildBudgetVsActual', () => {
  it('reads one row per program plus the uncoded row, expenses in the period only', () => {
    const report = buildBudgetVsActual({ budget, lines, programs, transactions });
    expect(report.rows.map((r) => [r.label, r.planned, r.actual, r.variance, r.used])).toEqual([
      ['Meals', 20000, 12000, 8000, 0.6],
      ['Youth', 8000, 9000, -1000, 1.125],
      ['Garden', 0, 0, 0, null],
      ['Program p9 (not on the programs list)', 0, 150, -150, null],
      ['Not coded to a program', 2000, 400, 1600, 0.2],
    ]);
    expect(report.totalPlanned).toBe(30000);
    expect(report.totalActual).toBe(21550);
    expect(report.totalVariance).toBe(8450);
    expect(report.transactionsInPeriod).toBe(5);
    expect(report.issues).toEqual([
      '1 expense in the period is not coded to a program and sits on their own row.',
      '1 program on the budget or the ledger is not on the programs list.',
    ]);
  });

  it('names an empty budget, a total that disagrees with its lines, and a period without expenses', () => {
    const report = buildBudgetVsActual({
      budget: { ...budget, periodStart: null, fiscalYear: null, totalAmount: 500 },
      lines: [],
      programs,
      transactions: [],
      now: new Date('2026-09-17'),
    });
    expect(report.rows).toHaveLength(3);
    expect(report.rows.every((r) => r.planned === 0 && r.actual === 0 && r.used === null)).toBe(
      true,
    );
    expect(report.issues).toEqual([
      'The budget "FY2026 operating budget" has no period or fiscal year, so this report uses Calendar year 2026.',
      'The active budget has no line items; every plan reads as zero.',
      'The budget total (500.00) differs from the sum of its lines (0.00).',
      'No expense transactions are recorded for Calendar year 2026.',
    ]);
    const disagreeing = buildBudgetVsActual({
      budget: { ...budget, totalAmount: 31000 },
      lines,
      programs,
      transactions,
    });
    expect(disagreeing.issues[0]).toBe(
      'The budget total (31000.00) differs from the sum of its lines (30000.00).',
    );
  });
});
