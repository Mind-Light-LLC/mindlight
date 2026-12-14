import { describe, expect, it } from 'vitest';
import type { FinancialTransaction } from '@/types/financials';
import type { BudgetRecord } from '../../../tabs/reporting/budget-vs-actual/budgetVsActualModel';
import { buildBudgetsFace } from './budgetsFace';
import type { BudgetRow, BudgetUnit, BudgetsFaceInput } from './budgetsFace';
import type { ActiveBudget } from './budgetsRead';

/** Monday November 9, 2026, local time: day 313 of 365 in fiscal year 2026. */
const NOW = new Date(2026, 10, 9, 10, 0);
const retry = async () => undefined;
const noFailures = { cash: false, transactions: false, revenueMix: false };
const PROGRAMS: [string, string, number][] = [
  ['p1', 'Youth Housing', 150000],
  ['p2', 'After School', 90000],
  ['p3', 'College', 50000],
  ['p4', 'Mentoring', 40000],
];

const spend = (amount: number, date: string, program_id?: string): FinancialTransaction => {
  return {
    nonprofit_id: 'o',
    amount,
    transaction_date: date,
    transaction_type: 'expense',
    program_id,
  };
};

function value(budget: Partial<BudgetRecord> | null = {}): ActiveBudget {
  const record = { id: 'b1', name: '2026 budget', status: 'active', fiscalYear: 2026 };
  return {
    budget: budget && { ...record, periodStart: null, periodEnd: null, totalAmount: 0, ...budget },
    lines: PROGRAMS.map(([programId, , plannedAmount]) => {
      return { id: `l-${programId}`, programId, category: null, plannedAmount };
    }),
    programs: [...PROGRAMS.map(([id, name]) => ({ id, name })), { id: 'p5', name: 'Arts' }],
  };
}

function input(over: Partial<BudgetsFaceInput> = {}): BudgetsFaceInput {
  const transactions = [
    spend(138000, '2026-10-02', 'p1'),
    spend(99999, '2025-06-01', 'p1'),
    spend(54900, '2026-09-14', 'p2'),
    spend(24000, '2026-08-01', 'p3'),
    spend(41600, '2026-10-20', 'p4'),
    spend(1000, '2026-05-05', 'p5'),
    spend(4200, '2026-11-03'),
  ];
  const nonprofit = { id: 'o', fiscal_year_start_month: 1 };
  const budget = { status: 'ready' as const, value: value() };
  return {
    readiness: { state: 'ready', retry },
    readFailures: noFailures,
    nonprofit,
    transactions,
    budget,
    ...over,
  };
}
const ready = (budget: Partial<BudgetRecord> | null) => ({
  budget: { status: 'ready' as const, value: value(budget) },
});

describe('buildBudgetsFace', () => {
  it('leads with totalPlanned, concise on-pace subtitle, top visual rows, and zero apology notes', () => {
    const face = buildBudgetsFace(input(), 'tall', NOW);
    const expectedUnit: BudgetUnit = 'planned';
    expect(face).toMatchObject({
      state: 'ready',
      totalPlanned: 330000,
      totalSpent: 258500,
      unit: expectedUnit,
      onBudget: 3,
      withPlan: 4,
      line: '3 of 4 programs on pace',
      period: 'Fiscal year 2026',
      hidden: 1,
      flag: 'Mentoring is over',
      notes: [],
    });
    expect(face.pace).toBeCloseTo(313 / 365, 5);
    expect(face.rows.map((row: BudgetRow) => [row.name, row.spent, row.planned, row.over])).toEqual(
      [
        ['Mentoring', 41600, 40000, true],
        ['Youth Housing', 138000, 150000, false],
        ['After School', 54900, 90000, false],
      ],
    );
  });

  it('scales planned and spent figures by period (month / 12, quarter / 4, year 1x) and formats $0-spent budgets cleanly', () => {
    const thirteenLines = Array.from({ length: 13 }, (_, idx) => ({
      id: `l-${idx}`,
      programId: `p-${idx}`,
      category: null,
      plannedAmount: idx === 0 ? 739357 : 200000,
    }));
    const thirteenPrograms = Array.from({ length: 13 }, (_, idx) => ({
      id: `p-${idx}`,
      name: `Program ${idx + 1}`,
    }));
    const unspentInput = (period?: BudgetsFaceInput['period']) =>
      input({
        period,
        transactions: [],
        budget: {
          status: 'ready',
          value: {
            budget: {
              id: 'b-13',
              name: 'FY26 Operating',
              status: 'active',
              fiscalYear: 2026,
              periodStart: null,
              periodEnd: null,
              totalAmount: 3139357,
            },
            lines: thirteenLines,
            programs: thirteenPrograms,
          },
        },
      });

    const yearly = buildBudgetsFace(unspentInput('year'), 'tall', NOW);
    expect([yearly.totalPlanned, yearly.totalSpent, yearly.unit, yearly.line]).toEqual([
      3139357,
      0,
      'planned',
      '13 programs · $0 spent',
    ]);
    expect(yearly.rows).toHaveLength(3);
    expect(yearly.rows[0]?.name).toBe('Program 1');

    const quarterly = buildBudgetsFace(unspentInput('quarter'), 'wide', NOW);
    expect([quarterly.totalPlanned, quarterly.unit]).toEqual([784839, 'planned / qtr']);
    expect(quarterly.rows).toHaveLength(3);

    const monthly = buildBudgetsFace(unspentInput('month'), 'large', NOW);
    expect([monthly.totalPlanned, monthly.unit]).toEqual([261613, 'planned / mo']);
    expect(monthly.rows).toHaveLength(4);
  });

  it('caps rows at 0 on 1x1, 3 on wide/tall, and 4 on large with zero multi-sentence period apology notes', () => {
    expect(buildBudgetsFace(input(), '1x1', NOW).rows).toEqual([]);
    expect(buildBudgetsFace(input(), 'wide', NOW).rows).toHaveLength(3);
    expect(buildBudgetsFace(input(), 'large', NOW).rows).toHaveLength(4);

    const dated = ready({ periodStart: '2026-07-01', periodEnd: '2027-06-30' });
    expect(buildBudgetsFace(input(dated), '1x1', NOW).period).toBe('July 1, 2026 to June 30, 2027');

    const past = buildBudgetsFace(input(ready({ fiscalYear: 2025 })), 'tall', NOW);
    expect([past.pace, past.notes]).toEqual([null, []]);

    const undated = buildBudgetsFace(input(ready({ fiscalYear: null })), 'tall', NOW);
    expect([undated.period, undated.pace, undated.notes]).toEqual(['Calendar year 2026', null, []]);
  });

  it('says when nothing is planned, and keeps a failed read or a load apart from it', () => {
    expect(buildBudgetsFace(input(ready(null)), 'tall', NOW)).toMatchObject({
      state: 'empty',
      line: 'No budget is planned yet, so spending has no plan to be measured against.',
    });
    const blank = { budget: { status: 'ready' as const, value: { ...value(), lines: [] } } };
    expect(buildBudgetsFace(input(blank), 'tall', NOW).line).toBe(
      'No program has a planned amount in "2026 budget" yet.',
    );
    const failures: Partial<BudgetsFaceInput>[] = [
      { budget: { status: 'error', value: null } },
      { readFailures: { ...noFailures, transactions: true } },
      { readiness: { state: 'error', retry } },
    ];
    for (const failed of failures) {
      expect(buildBudgetsFace(input(failed), 'tall', NOW)).toMatchObject({
        state: 'error',
        rows: [],
      });
    }
    const loading = input({ budget: { status: 'loading', value: null } });
    expect(buildBudgetsFace(loading, 'tall', NOW).state).toBe('loading');
  });
});
