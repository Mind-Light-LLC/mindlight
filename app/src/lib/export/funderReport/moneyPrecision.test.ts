import { describe, expect, it } from 'vitest';
import {
  buildFunderReport,
  computeStructuredBudgetTotals,
  type FunderReportInput,
  type StructuredBudgetLineItem,
} from './model';

function input(overrides: Partial<FunderReportInput> = {}): FunderReportInput {
  return {
    organizationName: 'Example nonprofit',
    funderName: 'Example foundation',
    grantTitle: 'Learning grant',
    amountAwarded: 200,
    periodStart: '2026-01-01',
    periodEnd: '2026-03-31',
    programs: [{ id: 'p1', name: 'Learning' }],
    allocations: [{ id: 'a1', program_id: 'p1', allocated_amount: 200, status: 'approved' }],
    outcomes: [],
    spend: [{ program_id: 'p1', amount: 0.1 }],
    allocationReadStatus: 'complete',
    spendReadStatus: 'complete',
    spendBasis: 'project-to-date',
    asOf: '2026-04-02T12:00:00Z',
    ...overrides,
  };
}

function figure(request: FunderReportInput, key: string) {
  const found = buildFunderReport(request).figures.find((item) => item.key === key);
  if (!found) throw new Error(`Missing report figure: ${key}`);
  return found;
}

const expenses = (amounts: number[]) => amounts.map((amount) => ({ program_id: 'p1', amount }));
const allocations = (amounts: number[]) =>
  amounts.map((allocated_amount, index) => ({
    id: `a${index}`,
    program_id: 'p1',
    allocated_amount,
    status: 'approved',
  }));

describe('exact report money aggregation', () => {
  it.each([
    [0.1, 100],
    [0.29, 290],
  ])('adds 1,000 valid %s expenses without accumulated decimal noise', (amount, expected) => {
    const request = input({ spend: expenses(Array<number>(1_000).fill(amount)) });
    expect(figure(request, 'spent').value).toBe(expected);
    expect(figure(request, 'remaining').value).toBe(200 - expected);
  });

  it('adds exact approved commitments while excluding proposed amounts', () => {
    const request = input({
      allocations: [
        ...allocations(Array<number>(1_000).fill(0.1)),
        { id: 'proposed', program_id: 'p1', allocated_amount: 1.005, status: 'proposed' },
      ],
    });
    expect(figure(request, 'allocated').value).toBe(100);
  });

  it.each([
    [0.3, 0.1, 0.2],
    [0.1, 0.3, -0.2],
  ])('subtracts %s awarded minus %s spent in cents', (amountAwarded, amount, expected) => {
    const request = input({ amountAwarded, spend: expenses([amount]) });
    expect(figure(request, 'remaining').value).toBe(expected);
    expect(figure(request, 'remaining').provenance.gaps).toEqual([]);
  });

  it.each([
    [50_000_000_000_000, 50_000_000_000_000],
    [70_368_744_177_664, 0.01],
  ])('blocks totals that overflow or lose a cent: %s plus %s', (first, second) => {
    const spending = figure(input({ spend: expenses([first, second]) }), 'spent');
    expect(spending.value).toBeNull();
    expect(spending.provenance.gaps).toEqual(
      expect.arrayContaining([expect.objectContaining({ severity: 'blocking' })]),
    );
    expect(
      figure(input({ allocations: allocations([first, second]) }), 'allocated').value,
    ).toBeNull();
  });

  it('blocks an unrepresentable remaining balance without changing its supported inputs', () => {
    const request = input({ amountAwarded: 70_368_744_177_665, spend: expenses([0.01]) });
    expect(figure(request, 'awarded').value).toBe(70_368_744_177_665);
    expect(figure(request, 'spent').value).toBe(0.01);
    expect(figure(request, 'remaining').value).toBeNull();
  });

  it.each([1.005, 1e-8, 0.01000001, -1, Number.NaN, Infinity, Number.MAX_SAFE_INTEGER])(
    'blocks unsupported monetary input %s without rounding it',
    (amount) => {
      expect(figure(input({ spend: expenses([amount]) }), 'spent').value).toBeNull();
      expect(figure(input({ allocations: allocations([amount]) }), 'allocated').value).toBeNull();
      const request = input({ amountAwarded: amount });
      expect(figure(request, 'awarded').value).toBeNull();
      expect(figure(request, 'remaining').value).toBeNull();
    },
  );

  it('retains the difference between verified zero and missing coverage', () => {
    expect(figure(input({ spend: [] }), 'spent').value).toBe(0);
    expect(figure(input({ spend: [], spendReadStatus: 'partial' }), 'spent').value).toBeNull();
    expect(figure(input({ allocations: [] }), 'allocated').value).toBeNull();
    expect(figure(input({ allocations: [] }), 'spent').value).toBeNull();
    expect(figure(input({ spendBasis: 'reporting-period' }), 'remaining').value).toBeNull();
  });
});

describe('integer-cent StructuredBudgetSchedule rollup', () => {
  const baseLines: StructuredBudgetLineItem[] = [
    {
      id: 'l-pers',
      category: 'personnel',
      label: 'Program Lead (0.5 FTE)',
      requestedCents: 4_500_000,
      committedMatchCents: 1_500_000,
      pendingOtherCents: 500_000,
      totalCents: 6_500_000,
      notes: null,
      sourceClass: 'board_approved_budget',
    },
    {
      id: 'l-fringe',
      category: 'fringe',
      label: 'Payroll taxes and health',
      requestedCents: 900_000,
      committedMatchCents: 300_000,
      pendingOtherCents: 0,
      totalCents: 1_200_000,
      notes: null,
      sourceClass: 'board_approved_budget',
    },
    {
      id: 'l-dir',
      category: 'program_direct',
      label: 'Participant supplies',
      requestedCents: 600_000,
      committedMatchCents: 0,
      pendingOtherCents: 200_000,
      totalCents: 800_000,
      notes: null,
      sourceClass: 'ledger_actuals',
    },
    {
      id: 'l-ind',
      category: 'indirect_nicra',
      label: '10% de minimis indirect',
      requestedCents: 600_000,
      committedMatchCents: 0,
      pendingOtherCents: 0,
      totalCents: 600_000,
      notes: null,
      sourceClass: 'board_approved_budget',
    },
  ];

  it('guarantees requested + committedMatch + pendingOther === total per row and grand total', () => {
    const rollup = computeStructuredBudgetTotals({
      indirectCostRatePct: 10,
      lines: baseLines,
      claimedTopLine: {
        requestedCents: 6_600_000,
        committedMatchCents: 1_800_000,
        pendingOtherCents: 700_000,
        totalCents: 9_100_000,
      },
      narrativeClaims: [
        { sectionId: 's-budget', target: 'total_requested', claimedCents: 6_600_000 },
        { sectionId: 's-budget', target: 'personnel', claimedCents: 4_500_000 },
      ],
    });
    expect(rollup.valid).toBe(true);
    expect(rollup.reconciliationDiscrepancies).toEqual([]);
    expect(rollup.directSubtotal.requestedCents).toBe(6_000_000);
    expect(rollup.indirectSubtotal.requestedCents).toBe(600_000);
    expect(rollup.effectiveIndirectRateBps).toBe(1_000);
    expect(
      rollup.grandTotals.requestedCents +
        rollup.grandTotals.committedMatchCents +
        rollup.grandTotals.pendingOtherCents,
    ).toBe(rollup.grandTotals.totalCents);
  });

  it('flags row_total_mismatch, indirect_rate_mismatch, top_line_mismatch, narrative_mismatch, and 990 lines', () => {
    const rollup = computeStructuredBudgetTotals({
      indirectCostRatePct: 10,
      lines: [
        { ...baseLines[0], totalCents: 6_500_001 },
        { ...baseLines[3], requestedCents: 900_000, totalCents: 900_000 },
        {
          id: 'l-990',
          category: 'other',
          label: '990 line',
          requestedCents: 100_000,
          committedMatchCents: 0,
          pendingOtherCents: 0,
          totalCents: 100_000,
          notes: null,
          sourceClass: 'tax_filing_990',
        },
      ],
      claimedTopLine: { requestedCents: 9_999_999 },
      narrativeClaims: [{ sectionId: 'sec-1', target: 'personnel', claimedCents: 5_000_000 }],
    });
    expect(rollup.valid).toBe(false);
    const codes = rollup.reconciliationDiscrepancies.map((d) => d.code);
    expect(codes).toContain('row_total_mismatch');
    expect(codes).toContain('indirect_rate_mismatch');
    expect(codes).toContain('top_line_mismatch');
    expect(codes).toContain('narrative_mismatch');
    expect(codes).toContain('missing_990_tax_year');
    expect(codes).toContain('disallowed_990_source');
  });

  it('rejects floating-point cent inputs instead of rounding them', () => {
    const rollup = computeStructuredBudgetTotals({
      lines: [{ ...baseLines[0], requestedCents: 100.5 }],
    });
    expect(rollup.valid).toBe(false);
    expect(rollup.reconciliationDiscrepancies[0].code).toBe('invalid_integer_cents');
  });
});
