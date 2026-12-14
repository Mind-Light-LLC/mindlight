import { describe, expect, it } from 'vitest';
import {
  BUDGET_SCHEDULE_CATEGORIES,
  computeStructuredBudgetTotals,
  type BudgetScheduleCategory,
  type StructuredBudgetLineItem,
} from './structuredBudget';

function makeLine(overrides: Partial<StructuredBudgetLineItem> = {}): StructuredBudgetLineItem {
  const requestedCents = overrides.requestedCents ?? 1_000_000;
  const committedMatchCents = overrides.committedMatchCents ?? 250_000;
  const pendingOtherCents = overrides.pendingOtherCents ?? 50_000;
  return {
    id: 'line-1',
    category: 'personnel',
    label: 'Program Coordinator (1.0 FTE)',
    requestedCents,
    committedMatchCents,
    pendingOtherCents,
    totalCents: overrides.totalCents ?? requestedCents + committedMatchCents + pendingOtherCents,
    notes: null,
    sourceClass: 'board_approved_budget',
    ...overrides,
  };
}

describe('BUDGET_SCHEDULE_CATEGORIES', () => {
  it('exposes the six canonical grant budget categories in order', () => {
    expect(BUDGET_SCHEDULE_CATEGORIES).toEqual([
      'personnel',
      'fringe',
      'program_direct',
      'equipment',
      'indirect_nicra',
      'other',
    ]);
  });
});

describe('computeStructuredBudgetTotals valid schedules', () => {
  it('returns zeroed subtotals and 0 bps indirect rate for an empty schedule', () => {
    const result = computeStructuredBudgetTotals({ lines: [] });
    expect(result.valid).toBe(true);
    expect(result.effectiveIndirectRateBps).toBe(0);
    expect(result.grandTotals).toEqual({
      requestedCents: 0,
      committedMatchCents: 0,
      pendingOtherCents: 0,
      totalCents: 0,
    });
    expect(result.reconciliationDiscrepancies).toEqual([]);
  });

  it('rolls up all categories, indirect rate, top-line claims, and narrative claims cleanly', () => {
    const lines: StructuredBudgetLineItem[] = [
      makeLine({
        id: 'l-pers',
        category: 'personnel',
        requestedCents: 5_000_000,
        committedMatchCents: 1_000_000,
        pendingOtherCents: 0,
      }),
      makeLine({
        id: 'l-fringe',
        category: 'fringe',
        requestedCents: 1_200_000,
        committedMatchCents: 300_000,
        pendingOtherCents: 0,
      }),
      makeLine({
        id: 'l-prog',
        category: 'program_direct',
        requestedCents: 2_800_000,
        committedMatchCents: 200_000,
        pendingOtherCents: 500_000,
        sourceClass: 'ledger_actuals',
      }),
      makeLine({
        id: 'l-equip',
        category: 'equipment',
        requestedCents: 600_000,
        committedMatchCents: 0,
        pendingOtherCents: 0,
      }),
      makeLine({
        id: 'l-other',
        category: 'other',
        requestedCents: 400_000,
        committedMatchCents: 0,
        pendingOtherCents: 0,
        sourceClass: 'audited_financials',
      }),
      makeLine({
        id: 'l-ind',
        category: 'indirect_nicra',
        requestedCents: 1_000_000,
        committedMatchCents: 0,
        pendingOtherCents: 0,
      }),
    ];

    const result = computeStructuredBudgetTotals({
      id: 'sched-fy26',
      title: 'FY26 Operating Grant Budget',
      fiscalYear: 2026,
      indirectCostRateBps: 1000,
      lines,
      claimedTopLine: {
        requestedCents: 11_000_000,
        committedMatchCents: 1_500_000,
        pendingOtherCents: 500_000,
        totalCents: 13_000_000,
        directSubtotalCents: 10_000_000,
        indirectCents: 1_000_000,
      },
      narrativeClaims: [
        { sectionId: 'exec', target: 'total_requested', claimedCents: 11_000_000 },
        { sectionId: 'exec', target: 'total_project', claimedCents: 13_000_000 },
        { sectionId: 'match', target: 'committed_match', claimedCents: 1_500_000 },
        { sectionId: 'match', target: 'pending_other', claimedCents: 500_000 },
        { sectionId: 'budget', target: 'direct_subtotal', claimedCents: 10_000_000 },
        { sectionId: 'budget', target: 'indirect', claimedCents: 1_000_000 },
        { sectionId: 'staff', target: 'personnel', claimedCents: 5_000_000 },
        { sectionId: 'staff', target: 'fringe', claimedCents: 1_200_000 },
      ],
    });

    expect(result.valid).toBe(true);
    expect(result.reconciliationDiscrepancies).toEqual([]);
    expect(result.directSubtotal).toEqual({
      requestedCents: 10_000_000,
      committedMatchCents: 1_500_000,
      pendingOtherCents: 500_000,
      totalCents: 12_000_000,
    });
    expect(result.indirectSubtotal.requestedCents).toBe(1_000_000);
    expect(result.grandTotals.totalCents).toBe(13_000_000);
    expect(result.effectiveIndirectRateBps).toBe(1000);
  });

  it('routes unrecognized runtime categories into the other direct bucket', () => {
    const result = computeStructuredBudgetTotals({
      lines: [
        makeLine({
          id: 'l-custom',
          category: 'travel_stipends' as BudgetScheduleCategory,
          requestedCents: 300_000,
          committedMatchCents: 0,
          pendingOtherCents: 0,
        }),
      ],
    });
    expect(result.valid).toBe(true);
    expect(result.categorySubtotals.other.requestedCents).toBe(300_000);
    expect(result.directSubtotal.requestedCents).toBe(300_000);
  });
});

describe('computeStructuredBudgetTotals discrepancy detection', () => {
  it('flags negative, fractional, non-finite, and overflowing integer cents', () => {
    const badScalars = computeStructuredBudgetTotals({
      lines: [
        makeLine({
          id: 'l-bad',
          requestedCents: -10,
          committedMatchCents: 12.5,
          pendingOtherCents: Number.NaN,
          totalCents: Number.POSITIVE_INFINITY,
        }),
      ],
    });
    expect(badScalars.valid).toBe(false);
    expect(badScalars.reconciliationDiscrepancies).toHaveLength(4);
    expect(
      badScalars.reconciliationDiscrepancies.every((d) => d.code === 'invalid_integer_cents'),
    ).toBe(true);
    expect(badScalars.reconciliationDiscrepancies[0]?.actualCents).toBe(-10);
    expect(badScalars.reconciliationDiscrepancies[2]?.actualCents).toBeNull();

    const rowOverflow = computeStructuredBudgetTotals({
      lines: [
        makeLine({
          id: 'l-row-overflow',
          requestedCents: Number.MAX_SAFE_INTEGER,
          committedMatchCents: 5,
          pendingOtherCents: 0,
          totalCents: Number.MAX_SAFE_INTEGER,
        }),
      ],
    });
    expect(rowOverflow.valid).toBe(false);
    expect(rowOverflow.reconciliationDiscrepancies[0]).toMatchObject({
      code: 'invalid_integer_cents',
      lineId: 'l-row-overflow',
      target: 'totalCents',
    });

    const rollupOverflow = computeStructuredBudgetTotals({
      lines: [
        makeLine({
          id: 'l-big-1',
          requestedCents: Number.MAX_SAFE_INTEGER - 10,
          committedMatchCents: 0,
          pendingOtherCents: 0,
          totalCents: Number.MAX_SAFE_INTEGER - 10,
        }),
        makeLine({
          id: 'l-big-2',
          requestedCents: 25,
          committedMatchCents: 0,
          pendingOtherCents: 0,
          totalCents: 25,
        }),
      ],
    });
    expect(rollupOverflow.valid).toBe(false);
    expect(
      rollupOverflow.reconciliationDiscrepancies.some(
        (d) => d.code === 'invalid_integer_cents' && d.target === 'grandTotals',
      ),
    ).toBe(true);
  });

  it('flags Form 990 lines with disallowed_990_source and missing_990_tax_year when omitted', () => {
    const result = computeStructuredBudgetTotals({
      lines: [
        makeLine({
          id: 'l-990-year',
          sourceClass: 'tax_filing_990',
          taxYear: 2024,
          requestedCents: 200_000,
          committedMatchCents: 0,
          pendingOtherCents: 0,
        }),
        makeLine({
          id: 'l-990-noyear',
          sourceClass: 'tax_filing_990',
          taxYear: null,
          requestedCents: -1,
          committedMatchCents: 0,
          pendingOtherCents: 0,
          totalCents: 0,
        }),
      ],
    });
    expect(result.valid).toBe(false);
    const byLineAndCode = result.reconciliationDiscrepancies.map((d) => `${d.lineId}:${d.code}`);
    expect(byLineAndCode).toContain('l-990-year:disallowed_990_source');
    expect(byLineAndCode).not.toContain('l-990-year:missing_990_tax_year');
    expect(byLineAndCode).toContain('l-990-noyear:missing_990_tax_year');
    expect(byLineAndCode).toContain('l-990-noyear:disallowed_990_source');
  });

  it('flags row total, indirect rate, top-line, and narrative discrepancies', () => {
    const result = computeStructuredBudgetTotals({
      indirectCostRatePct: 10,
      lines: [
        makeLine({
          id: 'l-direct',
          category: 'personnel',
          requestedCents: 1_000_000,
          committedMatchCents: 100_000,
          pendingOtherCents: 50_000,
          totalCents: 1_100_000,
        }),
        makeLine({
          id: 'l-indirect',
          category: 'indirect_nicra',
          requestedCents: 150_000,
          committedMatchCents: 0,
          pendingOtherCents: 0,
          totalCents: 150_000,
        }),
      ],
      claimedTopLine: {
        requestedCents: 1_200_000,
        committedMatchCents: 999_999,
        pendingOtherCents: 1,
        totalCents: 2_000_000,
        directSubtotalCents: 900_000,
        indirectCents: 100_000,
      },
      narrativeClaims: [
        {
          sectionId: 'sec-1',
          target: 'total_requested',
          claimedCents: 1_200_000,
          quote: 'We request $12,000.',
        },
        { sectionId: 'sec-2', target: 'indirect', claimedCents: 100_000 },
      ],
    });

    expect(result.valid).toBe(false);
    const codes = result.reconciliationDiscrepancies.map((d) => d.code);
    expect(codes).toContain('row_total_mismatch');
    expect(codes).toContain('indirect_rate_mismatch');
    expect(codes.filter((c) => c === 'top_line_mismatch')).toHaveLength(6);
    expect(codes.filter((c) => c === 'narrative_mismatch')).toHaveLength(2);
    const quoted = result.reconciliationDiscrepancies.find((d) => d.sectionId === 'sec-1');
    expect(quoted?.quote).toBe('We request $12,000.');
  });
});
