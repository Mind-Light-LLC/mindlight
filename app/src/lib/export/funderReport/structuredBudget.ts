import { isValidTaxYear, type AccountingSourceClass } from './sourceClass';

export const BUDGET_SCHEDULE_CATEGORIES = [
  'personnel',
  'fringe',
  'program_direct',
  'equipment',
  'indirect_nicra',
  'other',
] as const;

export type BudgetScheduleCategory = (typeof BUDGET_SCHEDULE_CATEGORIES)[number];
const CATEGORY_SET: ReadonlySet<string> = new Set(BUDGET_SCHEDULE_CATEGORIES);

export interface StructuredBudgetLineItem {
  id: string;
  category: BudgetScheduleCategory;
  label: string;
  requestedCents: number;
  committedMatchCents: number;
  pendingOtherCents: number;
  totalCents: number;
  notes: string | null;
  sourceClass: AccountingSourceClass;
  taxYear?: number | null;
}

export interface StructuredBudgetSubtotal {
  requestedCents: number;
  committedMatchCents: number;
  pendingOtherCents: number;
  totalCents: number;
}

export interface StructuredBudgetSchedule {
  id?: string;
  title?: string;
  fiscalYear?: number | null;
  indirectCostRatePct?: number | null;
  indirectCostRateBps?: number | null;
  lines: readonly StructuredBudgetLineItem[];
  claimedTopLine?: {
    requestedCents?: number | null;
    committedMatchCents?: number | null;
    pendingOtherCents?: number | null;
    totalCents?: number | null;
    directSubtotalCents?: number | null;
    indirectCents?: number | null;
  };
  narrativeClaims?: readonly {
    sectionId: string;
    target:
      | 'total_requested'
      | 'total_project'
      | 'committed_match'
      | 'pending_other'
      | 'direct_subtotal'
      | 'indirect'
      | BudgetScheduleCategory;
    claimedCents: number;
    quote?: string;
  }[];
}

export interface StructuredBudgetDiscrepancy {
  code:
    | 'invalid_integer_cents'
    | 'row_total_mismatch'
    | 'disallowed_990_source'
    | 'missing_990_tax_year'
    | 'indirect_rate_mismatch'
    | 'top_line_mismatch'
    | 'narrative_mismatch';
  lineId?: string;
  sectionId?: string;
  target?: string;
  expectedCents: number | null;
  actualCents: number | null;
  message: string;
  quote?: string;
}

export interface StructuredBudgetRollupResult {
  valid: boolean;
  categorySubtotals: Record<BudgetScheduleCategory, StructuredBudgetSubtotal>;
  directSubtotal: StructuredBudgetSubtotal;
  indirectSubtotal: StructuredBudgetSubtotal;
  grandTotals: StructuredBudgetSubtotal;
  effectiveIndirectRateBps: number;
  reconciliationDiscrepancies: StructuredBudgetDiscrepancy[];
}

const emptySub = (): StructuredBudgetSubtotal => ({
  requestedCents: 0,
  committedMatchCents: 0,
  pendingOtherCents: 0,
  totalCents: 0,
});
const isSafeCents = (v: unknown): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;

function addSub(acc: StructuredBudgetSubtotal, req: number, match: number, pend: number): boolean {
  const r = acc.requestedCents + req;
  const m = acc.committedMatchCents + match;
  const p = acc.pendingOtherCents + pend;
  const t = r + m + p;
  if (![r, m, p, t].every(Number.isSafeInteger)) return false;
  acc.requestedCents = r;
  acc.committedMatchCents = m;
  acc.pendingOtherCents = p;
  acc.totalCents = t;
  return true;
}

export function computeStructuredBudgetTotals(
  schedule: StructuredBudgetSchedule,
): StructuredBudgetRollupResult {
  const discrepancies: StructuredBudgetDiscrepancy[] = [];
  const categorySubtotals: Record<BudgetScheduleCategory, StructuredBudgetSubtotal> = {
    personnel: emptySub(),
    fringe: emptySub(),
    program_direct: emptySub(),
    equipment: emptySub(),
    indirect_nicra: emptySub(),
    other: emptySub(),
  };
  const directSubtotal = emptySub();
  const indirectSubtotal = emptySub();
  const grandTotals = emptySub();

  for (const row of schedule.lines) {
    const pairs = [
      ['requestedCents', row.requestedCents],
      ['committedMatchCents', row.committedMatchCents],
      ['pendingOtherCents', row.pendingOtherCents],
      ['totalCents', row.totalCents],
    ] as const;
    let ok = true;
    for (const [target, val] of pairs) {
      if (!isSafeCents(val)) {
        ok = false;
        discrepancies.push({
          code: 'invalid_integer_cents',
          lineId: row.id,
          target,
          expectedCents: null,
          actualCents: typeof val === 'number' && Number.isFinite(val) ? val : null,
          message: `Line "${row.label}" (${row.id}) ${target} must be a non-negative safe integer in cents.`,
        });
      }
    }
    if (row.sourceClass === 'tax_filing_990') {
      if (!isValidTaxYear(row.taxYear)) {
        discrepancies.push({
          code: 'missing_990_tax_year',
          lineId: row.id,
          expectedCents: null,
          actualCents: ok ? row.totalCents : null,
          message: `Line "${row.label}" (${row.id}) cites tax_filing_990 without taxYear.`,
        });
      }
      discrepancies.push({
        code: 'disallowed_990_source',
        lineId: row.id,
        expectedCents: 0,
        actualCents: ok ? row.totalCents : null,
        message: `Line "${row.label}" (${row.id}) cites Form 990 tax-filing figures in an operating budget schedule.`,
      });
    }
    if (!ok) continue;
    const expectedRow = row.requestedCents + row.committedMatchCents + row.pendingOtherCents;
    if (!Number.isSafeInteger(expectedRow)) {
      discrepancies.push({
        code: 'invalid_integer_cents',
        lineId: row.id,
        target: 'totalCents',
        expectedCents: null,
        actualCents: row.totalCents,
        message: `Line "${row.label}" (${row.id}) component cents overflow safe integer precision.`,
      });
      continue;
    }
    if (row.totalCents !== expectedRow) {
      discrepancies.push({
        code: 'row_total_mismatch',
        lineId: row.id,
        expectedCents: expectedRow,
        actualCents: row.totalCents,
        message: `Line "${row.label}" (${row.id}) totalCents (${row.totalCents}) != ${expectedRow}.`,
      });
    }
    const cat = CATEGORY_SET.has(row.category) ? row.category : 'other';
    const group = cat === 'indirect_nicra' ? indirectSubtotal : directSubtotal;
    const args = [row.requestedCents, row.committedMatchCents, row.pendingOtherCents] as const;
    if (
      !addSub(categorySubtotals[cat], ...args) ||
      !addSub(group, ...args) ||
      !addSub(grandTotals, ...args)
    ) {
      discrepancies.push({
        code: 'invalid_integer_cents',
        lineId: row.id,
        target: 'grandTotals',
        expectedCents: null,
        actualCents: null,
        message: `Budget schedule rollup overflowed safe integer cents at line ${row.id}.`,
      });
    }
  }

  const effectiveIndirectRateBps =
    directSubtotal.requestedCents > 0
      ? Math.round((indirectSubtotal.requestedCents * 10_000) / directSubtotal.requestedCents)
      : 0;
  const rateBps =
    typeof schedule.indirectCostRateBps === 'number' &&
    Number.isFinite(schedule.indirectCostRateBps)
      ? Math.round(schedule.indirectCostRateBps)
      : typeof schedule.indirectCostRatePct === 'number' &&
          Number.isFinite(schedule.indirectCostRatePct)
        ? Math.round(schedule.indirectCostRatePct * 100)
        : null;
  if (rateBps !== null && rateBps >= 0) {
    const expIndirect = Math.round((directSubtotal.requestedCents * rateBps) / 10_000);
    if (Math.abs(indirectSubtotal.requestedCents - expIndirect) > 1) {
      discrepancies.push({
        code: 'indirect_rate_mismatch',
        target: 'indirect_nicra',
        expectedCents: expIndirect,
        actualCents: indirectSubtotal.requestedCents,
        message: `Indirect requested cents (${indirectSubtotal.requestedCents}) disagree with rate (${expIndirect}).`,
      });
    }
  }
  if (schedule.claimedTopLine) {
    for (const [target, claimed, expected] of [
      ['requestedCents', schedule.claimedTopLine.requestedCents, grandTotals.requestedCents],
      [
        'committedMatchCents',
        schedule.claimedTopLine.committedMatchCents,
        grandTotals.committedMatchCents,
      ],
      [
        'pendingOtherCents',
        schedule.claimedTopLine.pendingOtherCents,
        grandTotals.pendingOtherCents,
      ],
      ['totalCents', schedule.claimedTopLine.totalCents, grandTotals.totalCents],
      [
        'directSubtotalCents',
        schedule.claimedTopLine.directSubtotalCents,
        directSubtotal.requestedCents,
      ],
      ['indirectCents', schedule.claimedTopLine.indirectCents, indirectSubtotal.requestedCents],
    ] as const) {
      if (claimed != null && claimed !== expected) {
        discrepancies.push({
          code: 'top_line_mismatch',
          target,
          expectedCents: expected,
          actualCents: claimed,
          message: `Top-line ${target} (${claimed}) disagrees with schedule (${expected}).`,
        });
      }
    }
  }
  for (const claim of schedule.narrativeClaims ?? []) {
    const expected =
      claim.target === 'total_requested'
        ? grandTotals.requestedCents
        : claim.target === 'total_project'
          ? grandTotals.totalCents
          : claim.target === 'committed_match'
            ? grandTotals.committedMatchCents
            : claim.target === 'pending_other'
              ? grandTotals.pendingOtherCents
              : claim.target === 'direct_subtotal'
                ? directSubtotal.requestedCents
                : claim.target === 'indirect'
                  ? indirectSubtotal.requestedCents
                  : categorySubtotals[claim.target].requestedCents;
    if (claim.claimedCents !== expected) {
      discrepancies.push({
        code: 'narrative_mismatch',
        sectionId: claim.sectionId,
        target: claim.target,
        expectedCents: expected,
        actualCents: claim.claimedCents,
        quote: claim.quote,
        message: `Narrative ${claim.sectionId} claims ${claim.claimedCents} cents for ${claim.target} vs ${expected}.`,
      });
    }
  }
  return {
    valid: discrepancies.length === 0,
    categorySubtotals,
    directSubtotal,
    indirectSubtotal,
    grandTotals,
    effectiveIndirectRateBps,
    reconciliationDiscrepancies: discrepancies,
  };
}
