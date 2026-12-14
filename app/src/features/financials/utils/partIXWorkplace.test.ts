import { describe, it, expect } from 'vitest';
import { buildPartIXWorkplace } from './partIXWorkplace';

describe('buildPartIXWorkplace', () => {
  it('builds functional columns from data990 totals', () => {
    const model = buildPartIXWorkplace({
      programExpenses: 75000,
      managementExpenses: 15000,
      fundraisingExpenses: 10000,
      totalExpenses: 100000,
      functionalExpensesEstimated: true,
      functionalCoverage: 0.1,
    });

    expect(model.columns).toHaveLength(4);
    expect(model.columns[0].amount).toBe(75000);
    expect(model.columns[0].share).toBeCloseTo(0.75);
    expect(model.lines).toHaveLength(2);
    expect(model.estimated).toBe(true);
    expect(model.coveragePct).toBe(10);
    expect(model.note).toMatch(/estimate/i);
  });

  it('labels tagged provenance when not estimated', () => {
    const model = buildPartIXWorkplace({
      programExpenses: 80000,
      managementExpenses: 12000,
      fundraisingExpenses: 8000,
      totalExpenses: 100000,
      functionalExpensesEstimated: false,
      functionalCoverage: 0.92,
    });

    expect(model.estimated).toBe(false);
    expect(model.note).toMatch(/tagged spend/i);
  });
});
