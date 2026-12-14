import { describe, expect, it } from 'vitest';

import type { FinancialTransaction } from '@/types/financials';
import { buildRunwayFace, type RunwayFaceInput } from './runwayFace';

const expense = (amount: number, coded = false): FinancialTransaction => ({
  nonprofit_id: 'org-1',
  amount,
  transaction_date: '2026-11-01',
  transaction_type: 'expense',
  ...(coded ? { program_id: 'p1', category: 'Supplies' } : {}),
});

function runwayInput(
  over: Partial<RunwayFaceInput> = {},
  cash: Partial<RunwayFaceInput['cash']> = {},
): RunwayFaceInput {
  return {
    readiness: { state: 'ready', retry: async () => undefined },
    readFailures: { cash: false, transactions: false, revenueMix: false },
    cash: {
      nonprofit_id: 'org-1',
      bankBalance: 120000,
      currency: 'USD',
      cashKnown: true,
      cashSource: 'accounts',
      cashIssue: null,
      cashAsOf: '2026-11-08T15:00:00Z',
      unrestricted: 90000,
      restricted: 30000,
      runwayMonths: 8,
      weeklyForecast: [],
      manualCashTotal: 120000,
      restrictionSource: 'fund_ledger',
      provenanceCounts: { manualAccounts: 2, plaidAccounts: 0, funds: 2, avgMonthlyBurn: 15000 },
      ...cash,
    },
    monthlyBurn: 9000,
    transactions: [expense(15000, true)],
    donations: [],
    funds: [
      { id: 'f1', name: 'Operating', type: 'unrestricted', balance: 90000 },
      { id: 'f2', name: 'Youth grant', type: 'temporarily', balance: 30000 },
    ],
    accounts: {
      manual: [
        { id: 'a1', nonprofit_id: 'org-1', name: 'Savings reserve', balance: 20000 },
        { id: 'a2', nonprofit_id: 'org-1', name: 'Operating checking', balance: 100000 },
        { id: 'a3', nonprofit_id: 'org-1', name: 'Closed', balance: 5, is_active: false },
        { id: 'a4', nonprofit_id: 'org-1', name: 'Bank copy', balance: 7, plaid_account_id: 'x' },
      ],
      linked: [
        { id: 'p1', type: 'depository', name: 'Grant account', balance_current: 40000 },
        { id: 'p2', type: 'depository', name: 'Hidden', balance_current: 9, is_hidden: true },
        { id: 'p3', type: 'credit', name: 'Card', balance_current: 3 },
      ],
    },
    ...over,
  };
}

describe('buildRunwayFace', () => {
  it('counts months of costs covered by money free to spend with a 12-point trajectory', () => {
    const face = buildRunwayFace(runwayInput(), '1x1');
    expect(face).toMatchObject({
      state: 'ready',
      figure: { value: 6, unit: 'months' },
      line: '$90,000 free to spend · $15,000/mo pace',
      detail: null,
      missing: null,
      axis: ['Today', '6 mo', '12 mo'],
      band: 'healthy',
      flag: null,
      todo: null,
      asOf: '2026-11-08',
    });
    expect(face.series).toHaveLength(12);
    expect(face.series[0]).toBe(90000);
    expect(face.series[6]).toBe(0);
    expect(face.accounts).toEqual([]);
  });

  it('shows set-aside detail when wide, never prints apology text when tall, and lists accounts when large', () => {
    const wide = buildRunwayFace(runwayInput(), 'wide');
    expect(wide.line).toBe('$90,000 free to spend · $15,000/mo pace');
    expect(wide.detail).toBe('$30,000 more is set aside in 1 fund.');
    expect(wide.missing).toBeNull();
    const tall = buildRunwayFace(runwayInput(), 'tall');
    expect(tall.missing).toBeNull();
    expect(tall.series).toHaveLength(12);
    expect(tall.accounts).toEqual([]);
    const large = buildRunwayFace(runwayInput(), 'large');
    expect(large.accounts).toEqual([
      { name: 'Operating checking', balance: 100000 },
      { name: 'Grant account', balance: 40000 },
      { name: 'Savings reserve', balance: 20000 },
    ]);
  });

  it('flags a reserve below the 90 day floor, and reads the watch band without a flag', () => {
    const low = buildRunwayFace(
      runwayInput({}, { bankBalance: 20000, unrestricted: 20000 }),
      'wide',
    );
    expect(low).toMatchObject({ figure: { value: 1.3 }, band: 'critical' });
    expect(low.flag).toBe('Below the 90 day floor');
    expect(low.detail).toBe('Nothing is set aside for a purpose.');
    const watch = buildRunwayFace(
      runwayInput({}, { bankBalance: 50000, unrestricted: 50000 }),
      '1x1',
    );
    expect(watch).toMatchObject({ band: 'watch', flag: null });
  });

  it('shows dollars free to spend with a visual series and no duplicate stutter when burn is zero', () => {
    const noBurn = {
      provenanceCounts: { manualAccounts: 2, plaidAccounts: 0, funds: 2, avgMonthlyBurn: 0 },
    };
    const face = buildRunwayFace(runwayInput({ monthlyBurn: 0, transactions: [] }, noBurn), '1x1');
    expect(face).toMatchObject({
      figure: { value: 90000, unit: 'usd', label: 'free to spend' },
      line: '$30,000 set aside in restricted funds',
      note: null,
      todo: 'Record your spending',
      band: null,
    });
    expect(face.series.length).toBeGreaterThanOrEqual(2);
    expect(face.line).not.toContain('is free to spend');
  });

  it('derives monthly burn from active recurring expenses in cents and from planned annual budgets', () => {
    const noBurn = {
      provenanceCounts: { manualAccounts: 2, plaidAccounts: 0, funds: 2, avgMonthlyBurn: 0 },
    };
    const fromRecurring = buildRunwayFace(
      runwayInput(
        {
          monthlyBurn: 0,
          transactions: [],
          recurringExpenses: {
            status: 'ready',
            rows: [
              {
                id: 'r1',
                name: 'Office lease',
                amount: 500000,
                frequency: 'monthly',
                status: 'active',
              },
              {
                id: 'r2',
                name: 'Insurance',
                amount: 1500000,
                frequency: 'quarterly',
                status: 'active',
              },
              {
                id: 'r3',
                name: 'Paused tool',
                amount: 900000,
                frequency: 'monthly',
                status: 'paused',
              },
            ],
            retry: () => undefined,
          },
        },
        noBurn,
      ),
      '1x1',
    );
    // $5,000/mo + ($15,000 / 3)/mo = $10,000/mo -> $90,000 / $10,000 = 9 months.
    expect(fromRecurring.figure).toEqual({ value: 9, unit: 'months' });
    expect(fromRecurring.line).toBe('$90,000 free to spend · $10,000/mo pace');

    const fromBudget = buildRunwayFace(
      runwayInput(
        {
          monthlyBurn: 0,
          transactions: [],
          programBudgets: {
            rows: [],
            totalPlanned: 0,
            totalActual: 0,
            budgetId: 'b1',
            loading: false,
            error: false,
            saving: false,
            setPlanned: async () => true,
            refetch: async () => undefined,
            activeBudget: { id: 'b1', totalAmount: 180000 },
          },
        },
        noBurn,
      ),
      '1x1',
    );
    expect(fromBudget.figure).toEqual({ value: 6, unit: 'months' });
  });

  it('surfaces restricted funds and a 12-month spend-down curve when unrestricted cash is zero', () => {
    const apccFunds = Array.from({ length: 6 }, (_, idx) => ({
      id: `rf-${idx}`,
      name: `Grant ${idx + 1}`,
      type: 'temporarily',
      balance: idx === 0 ? 328906 : 300000,
    }));
    const face = buildRunwayFace(
      runwayInput(
        {
          monthlyBurn: 0,
          transactions: [],
          funds: apccFunds,
          accounts: { manual: [], linked: [] },
          programBudgets: {
            rows: [],
            totalPlanned: 3139356,
            totalActual: 0,
            budgetId: 'b-apcc',
            loading: false,
            error: false,
            saving: false,
            setPlanned: async () => true,
            refetch: async () => undefined,
          },
        },
        {
          bankBalance: 0,
          cashKnown: false,
          unrestricted: 0,
          restricted: 0,
          provenanceCounts: { manualAccounts: 0, plaidAccounts: 0, funds: 6, avgMonthlyBurn: 0 },
        },
      ),
      'tall',
    );
    expect(face).toMatchObject({
      state: 'ready',
      figure: { value: 1828906, unit: 'usd', label: 'in restricted funds' },
      line: '$261,613/mo planned pace · 6 funds',
      axis: ['M1', 'M6', 'M12'],
      missing: null,
    });
    expect(face.series).toHaveLength(12);
    expect(face.series[0]).toBe(1828906);

    const plannedOnly = buildRunwayFace(
      runwayInput(
        {
          monthlyBurn: 0,
          transactions: [],
          funds: [],
          accounts: { manual: [], linked: [] },
          programBudgets: {
            rows: [],
            totalPlanned: 120000,
            totalActual: 0,
            budgetId: 'b-plan',
            loading: false,
            error: false,
            saving: false,
            setPlanned: async () => true,
            refetch: async () => undefined,
          },
        },
        {
          bankBalance: 0,
          cashKnown: false,
          unrestricted: 0,
          provenanceCounts: { manualAccounts: 0, plaidAccounts: 0, funds: 0, avgMonthlyBurn: 0 },
        },
      ),
      '1x1',
    );
    expect(plannedOnly).toMatchObject({
      state: 'ready',
      figure: { value: 10000, unit: 'usd', label: '/ mo planned' },
      line: '$120,000 annual operating plan',
    });
  });

  it('holds months back when donated goods are income with no matching expense', () => {
    const donations = [{ is_noncash: true, amount: 5000, status: 'completed' }];
    const face = buildRunwayFace(runwayInput({ donations }), '1x1');
    expect(face.figure).toEqual({ value: 90000, unit: 'usd', label: 'free to spend' });
    expect(face.todo).toBe('Code the in-kind expense');
  });

  it('holds months back when no spending moved cash', () => {
    const inKind = { ...expense(180000), is_noncash: true } as FinancialTransaction;
    const face = buildRunwayFace(runwayInput({ transactions: [inKind] }), '1x1');
    expect(face.figure).toEqual({ value: 90000, unit: 'usd', label: 'free to spend' });
    expect(face.todo).toBe('Record your cash spending');
  });

  it('never draws a number it cannot stand behind, and returns empty only when truly blank', () => {
    const issue = 'Match manual accounts to linked bank accounts before combining balances.';
    expect(buildRunwayFace(runwayInput({}, { cashIssue: issue }), 'large')).toMatchObject({
      state: 'ready',
      figure: null,
      note: issue,
      flag: 'Review accounts',
      accounts: [],
    });
    expect(
      buildRunwayFace(
        runwayInput(
          { monthlyBurn: 0, transactions: [], funds: [] },
          {
            bankBalance: 0,
            cashKnown: false,
            unrestricted: 0,
            provenanceCounts: { manualAccounts: 0, plaidAccounts: 0, funds: 0, avgMonthlyBurn: 0 },
          },
        ),
        'wide',
      ),
    ).toMatchObject({
      state: 'empty',
      figure: null,
      line: 'No cash balance is recorded yet, so runway cannot be counted.',
      todo: 'Record a cash balance in Funds',
    });
  });

  it('tells a failed read and a load apart from an empty record', () => {
    const failed = { cash: true, transactions: false, revenueMix: false };
    expect(buildRunwayFace(runwayInput({ readFailures: failed }), '1x1')).toMatchObject({
      state: 'error',
      line: 'Cash balances could not be loaded.',
    });
    const errored = { state: 'error' as const, retry: async () => undefined };
    expect(buildRunwayFace(runwayInput({ readiness: errored }), '1x1').state).toBe('error');
    const loading = { state: 'loading' as const, retry: async () => undefined };
    expect(buildRunwayFace(runwayInput({ readiness: loading }), '1x1')).toMatchObject({
      state: 'loading',
      figure: null,
    });
  });

  it('leaves out a balance date nobody recorded', () => {
    const face = buildRunwayFace(runwayInput({}, { cashAsOf: null }), '1x1');
    expect(face).toMatchObject({ state: 'ready', asOf: null });
  });
});
