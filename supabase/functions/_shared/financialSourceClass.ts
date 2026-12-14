/**
 * Canonical Accounting Source-Class contract and integer-cent Structured Budget
 * Schedule rollup validator (Edge / Deno runtime).
 *
 * Enforces the BUILD_MAP financial source rule:
 *   - Funder-facing operating figures come from `audited_financials`,
 *     `ledger_actuals`, or `board_approved_budget`, never from `tax_filing_990`.
 *   - Every `tax_filing_990` figure must carry an explicit `taxYear` formatted as
 *     `"IRS Form 990 tax filing (TY <year>)"` and may never be blended unlabeled
 *     with operating budgets or ledger actuals.
 *   - Every `StructuredBudgetSchedule` runs in exact integer cents and guarantees
 *     `requestedCents + committedMatchCents + pendingOtherCents === totalCents`
 *     per row and across subtotals and indirect cost rates.
 *
 * Pure; no I/O, no cross-runtime imports, no `any`, no em dashes.
 */

export const ACCOUNTING_SOURCE_CLASSES = [
  'audited_financials',
  'ledger_actuals',
  'board_approved_budget',
  'tax_filing_990',
] as const;

export type AccountingSourceClass = (typeof ACCOUNTING_SOURCE_CLASSES)[number];

const ACCOUNTING_SOURCE_SET: ReadonlySet<string> = new Set(ACCOUNTING_SOURCE_CLASSES);

export function isAccountingSourceClass(value: unknown): value is AccountingSourceClass {
  return typeof value === 'string' && ACCOUNTING_SOURCE_SET.has(value);
}

/**
 * True only for accounting sources valid in funder-facing operating budgets,
 * financial statements, and grant spend reports (`BUILD_MAP.md` 990 source rule).
 */
export function isFunderOperatingSource(cls: AccountingSourceClass): boolean {
  switch (cls) {
    case 'audited_financials':
    case 'ledger_actuals':
    case 'board_approved_budget':
      return true;
    case 'tax_filing_990':
      return false;
  }
}

export function isValidTaxYear(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1990 && value <= 2100;
}

export class FinancialSourceClassError extends Error {
  readonly code: 'missing_990_tax_year' | 'disallowed_990_operating_blend' | 'invalid_source_class';

  constructor(
    code: 'missing_990_tax_year' | 'disallowed_990_operating_blend' | 'invalid_source_class',
    message: string,
  ) {
    super(message);
    this.name = 'FinancialSourceClassError';
    this.code = code;
  }
}

export interface FinancialSourceAttribution {
  sourceClass: AccountingSourceClass;
  taxYear?: number | null;
  fiscalYear?: number | null;
  label?: string | null;
}

export interface SourceAttributionValidationResult {
  valid: boolean;
  label: string | null;
  errors: string[];
}

/**
 * Format a canonical human-readable provenance label for an accounting source.
 * Throws `FinancialSourceClassError` if `sourceClass === 'tax_filing_990'` lacks
 * a valid four-digit `taxYear`.
 */
export function formatAccountingSourceLabel(attribution: FinancialSourceAttribution): string {
  if (!isAccountingSourceClass(attribution.sourceClass)) {
    throw new FinancialSourceClassError(
      'invalid_source_class',
      `Unknown accounting source class: ${String(attribution.sourceClass)}`,
    );
  }
  if (attribution.sourceClass === 'tax_filing_990') {
    const ty = attribution.taxYear;
    if (!isValidTaxYear(ty)) {
      throw new FinancialSourceClassError(
        'missing_990_tax_year',
        'IRS Form 990 tax-filing figures require an explicit four-digit taxYear (TY <year>).',
      );
    }
    return `IRS Form 990 tax filing (TY ${ty})`;
  }
  const fy = isValidTaxYear(attribution.fiscalYear) ? ` (FY ${attribution.fiscalYear})` : '';
  switch (attribution.sourceClass) {
    case 'audited_financials':
      return `Audited financial statements${fy}`;
    case 'ledger_actuals':
      return `Ledger actuals${fy}`;
    case 'board_approved_budget':
      return `Board-approved budget${fy}`;
  }
}

/** Non-throwing validator for a single accounting source attribution. */
export function validateSourceAttribution(
  attribution: FinancialSourceAttribution,
): SourceAttributionValidationResult {
  const errors: string[] = [];
  if (!isAccountingSourceClass(attribution.sourceClass)) {
    return {
      valid: false,
      label: null,
      errors: [`Invalid accounting source class: ${String(attribution.sourceClass)}`],
    };
  }
  if (attribution.sourceClass === 'tax_filing_990') {
    if (!isValidTaxYear(attribution.taxYear)) {
      errors.push(
        'IRS Form 990 tax-filing figures require an explicit four-digit taxYear (TY <year>).',
      );
      return { valid: false, label: null, errors };
    }
    const requiredLabel = `IRS Form 990 tax filing (TY ${attribution.taxYear})`;
    if (
      typeof attribution.label === 'string' &&
      attribution.label.trim().length > 0 &&
      !attribution.label.includes(requiredLabel)
    ) {
      errors.push(
        `Form 990 attribution label must include "${requiredLabel}" so tax-return figures are never presented unlabeled.`,
      );
      return { valid: false, label: requiredLabel, errors };
    }
    return { valid: true, label: requiredLabel, errors: [] };
  }
  return {
    valid: true,
    label: formatAccountingSourceLabel(attribution),
    errors: [],
  };
}

/**
 * Validate a set of figures contributing to an operating budget or grant spend
 * total. Refuses any `tax_filing_990` source (both standalone and blended with
 * operating sources) and surfaces missing `taxYear` / missing 990 label errors.
 */
export function validateOperatingSourceSet(sources: readonly FinancialSourceAttribution[]): {
  allowed: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  let hasOperating = false;
  let has990 = false;

  for (const src of sources) {
    const check = validateSourceAttribution(src);
    for (const err of check.errors) {
      if (!errors.includes(err)) errors.push(err);
    }
    if (!isAccountingSourceClass(src.sourceClass)) continue;
    if (isFunderOperatingSource(src.sourceClass)) {
      hasOperating = true;
    } else {
      has990 = true;
    }
  }

  if (has990 && hasOperating) {
    errors.push(
      'Cannot blend IRS Form 990 tax-filing figures with operating budgets, ledger actuals, or audited financial statements.',
    );
  } else if (has990) {
    errors.push(
      'IRS Form 990 tax-filing figures cannot be cited as an operating budget, audited financial statement, or grant spend source.',
    );
  }

  return { allowed: errors.length === 0, errors };
}

/**
 * Throws `FinancialSourceClassError` when `tax_filing_990` figures are blended
 * with operating sources or lack required `"IRS Form 990 tax filing (TY <year>)"`
 * attribution.
 */
export function assertNoUnlabeled990Blending(sources: readonly FinancialSourceAttribution[]): void {
  let hasOperating = false;
  let has990 = false;
  for (const src of sources) {
    const check = validateSourceAttribution(src);
    if (!check.valid) {
      throw new FinancialSourceClassError(
        src.sourceClass === 'tax_filing_990' ? 'missing_990_tax_year' : 'invalid_source_class',
        check.errors.join(' '),
      );
    }
    if (isFunderOperatingSource(src.sourceClass)) {
      hasOperating = true;
    } else {
      has990 = true;
    }
  }
  if (has990 && hasOperating) {
    throw new FinancialSourceClassError(
      'disallowed_990_operating_blend',
      'Cannot blend IRS Form 990 tax-filing figures with operating budgets, ledger actuals, or audited financial statements.',
    );
  }
}

const FORM_990_CHUNK_RE =
  /^\s*(?:#\s*)?Financial Summary\s*(?::|-|$)|\b(?:form\s*990(?:-pf|-ez|-n)?|irs\s*990|public\s+irs\s+form\s+990|propublica)\b/im;
const AUDIT_OR_BOOKS_OVERRIDE_RE =
  /\b(?:independent\s+audit(?:or)?|audited\s+financial\s+statements?|unmodified\s+opinion|unqualified\s+opinion|trial\s+balance|quickbooks\s+online)\b/i;

/** Detect whether a knowledge chunk or metadata record represents an IRS Form 990 source. */
export function isForm990Text(
  text: string,
  sourceKind?: string | null,
  metadata?: Record<string, unknown> | null,
): boolean {
  const kind = typeof sourceKind === 'string' ? sourceKind.toLowerCase() : '';
  if (kind.includes('990')) return true;
  if (metadata) {
    const metaBlob = [metadata.label, metadata.title, metadata.source, metadata.doc_kind]
      .filter((v) => typeof v === 'string')
      .join(' ');
    if (/\b990\b/i.test(metaBlob)) return true;
  }
  if (!FORM_990_CHUNK_RE.test(text)) return false;
  if (AUDIT_OR_BOOKS_OVERRIDE_RE.test(text) && !/Financial Summary/i.test(text)) return false;
  return true;
}

/** Extract a four-digit tax year from Form 990 chunk text or metadata, or null when unrecorded. */
export function detectForm990TaxYear(
  text: string,
  metadata?: Record<string, unknown> | null,
): number | null {
  if (metadata) {
    for (const key of ['tax_year', 'taxYear', 'fiscal_year', 'fiscalYear']) {
      const raw = metadata[key];
      const num =
        typeof raw === 'number' ? raw : typeof raw === 'string' ? Number(raw) : Number.NaN;
      if (isValidTaxYear(num)) return num;
    }
  }
  const match =
    /\b(?:tax\s+year|TY|FY)\s*(20\d{2}|199\d)\b/i.exec(text) ??
    /\b(20\d{2}|199\d)\s+Form\s*990\b/i.exec(text);
  if (!match) return null;
  const parsed = Number(match[1]);
  return isValidTaxYear(parsed) ? parsed : null;
}

// ─── Structured Budget Schedules (exact integer cents) ───────────────────────

export const BUDGET_SCHEDULE_CATEGORIES = [
  'personnel',
  'fringe',
  'program_direct',
  'equipment',
  'indirect_nicra',
  'other',
] as const;

export type BudgetScheduleCategory = (typeof BUDGET_SCHEDULE_CATEGORIES)[number];

const BUDGET_CATEGORY_SET: ReadonlySet<string> = new Set(BUDGET_SCHEDULE_CATEGORIES);

export function isBudgetScheduleCategory(value: unknown): value is BudgetScheduleCategory {
  return typeof value === 'string' && BUDGET_CATEGORY_SET.has(value);
}

/** Deterministic mapping from free-text budget/ledger category strings to `BudgetScheduleCategory`. */
export function mapCategoryToScheduleCategory(
  rawCategory: string | null | undefined,
): BudgetScheduleCategory {
  const folded = (rawCategory ?? '').trim().toLowerCase();
  if (!folded) return 'other';
  if (
    /\b(?:fringe|benefits?|payroll\s+tax(?:es)?|fica|health\s+insurance|retirement)\b/.test(folded)
  ) {
    return 'fringe';
  }
  if (/\b(?:personnel|salary|salaries|wage|wages|staff|stipend)\b/.test(folded)) {
    return 'personnel';
  }
  if (/\b(?:indirect|nicra|overhead|admin(?:istrative)?\s+cost|de\s+minimis)\b/.test(folded)) {
    return 'indirect_nicra';
  }
  if (/\b(?:equipment|capital|hardware|vehicle|machinery)\b/.test(folded)) {
    return 'equipment';
  }
  if (
    /\b(?:program|direct|supplies|travel|contract|consultant|subaward|training|materials|operations|facilities|occupancy)\b/.test(
      folded,
    )
  ) {
    return 'program_direct';
  }
  return 'other';
}

/** Convert an exact max-2-decimal non-negative dollar amount into integer cents, or null if invalid. */
export function dollarsToExactCents(amount: number): number | null {
  if (!Number.isFinite(amount) || amount < 0) return null;
  const match = String(amount).match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const cents = BigInt(match[1]) * 100n + BigInt((match[2] ?? '').padEnd(2, '0'));
  return cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

/** Convert integer cents to a display dollar number (`cents / 100`). */
export function centsToDollars(cents: number): number {
  return cents / 100;
}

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

export type NarrativeClaimTarget =
  | 'total_requested'
  | 'total_project'
  | 'committed_match'
  | 'pending_other'
  | 'direct_subtotal'
  | 'indirect'
  | BudgetScheduleCategory;

export interface StructuredBudgetNarrativeClaim {
  sectionId: string;
  target: NarrativeClaimTarget;
  claimedCents: number;
  quote?: string;
}

export interface StructuredBudgetTopLineClaims {
  requestedCents?: number | null;
  committedMatchCents?: number | null;
  pendingOtherCents?: number | null;
  totalCents?: number | null;
  directSubtotalCents?: number | null;
  indirectCents?: number | null;
}

export interface StructuredBudgetSchedule {
  id?: string;
  title?: string;
  fiscalYear?: number | null;
  /** Optional NICRA / indirect rate in percentage points (for example `10` for 10%). */
  indirectCostRatePct?: number | null;
  /** Optional NICRA / indirect rate in basis points (for example `1000` for 10.00%). */
  indirectCostRateBps?: number | null;
  lines: readonly StructuredBudgetLineItem[];
  claimedTopLine?: StructuredBudgetTopLineClaims;
  narrativeClaims?: readonly StructuredBudgetNarrativeClaim[];
}

export type StructuredBudgetDiscrepancyCode =
  | 'invalid_integer_cents'
  | 'row_total_mismatch'
  | 'disallowed_990_source'
  | 'missing_990_tax_year'
  | 'indirect_rate_mismatch'
  | 'top_line_mismatch'
  | 'narrative_mismatch';

export interface StructuredBudgetDiscrepancy {
  code: StructuredBudgetDiscrepancyCode;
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

function emptySubtotal(): StructuredBudgetSubtotal {
  return {
    requestedCents: 0,
    committedMatchCents: 0,
    pendingOtherCents: 0,
    totalCents: 0,
  };
}

function isNonNegativeSafeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function addToSubtotal(
  acc: StructuredBudgetSubtotal,
  requestedCents: number,
  committedMatchCents: number,
  pendingOtherCents: number,
): boolean {
  const nextReq = acc.requestedCents + requestedCents;
  const nextMatch = acc.committedMatchCents + committedMatchCents;
  const nextPend = acc.pendingOtherCents + pendingOtherCents;
  const nextTotal = nextReq + nextMatch + nextPend;
  if (
    !Number.isSafeInteger(nextReq) ||
    !Number.isSafeInteger(nextMatch) ||
    !Number.isSafeInteger(nextPend) ||
    !Number.isSafeInteger(nextTotal)
  ) {
    return false;
  }
  acc.requestedCents = nextReq;
  acc.committedMatchCents = nextMatch;
  acc.pendingOtherCents = nextPend;
  acc.totalCents = nextTotal;
  return true;
}

/**
 * Deterministically validate and roll up an integer-cent `StructuredBudgetSchedule`.
 * Guarantees `requestedCents + committedMatchCents + pendingOtherCents === totalCents`
 * across every computed subtotal and surfaces explicit `reconciliationDiscrepancies`
 * whenever a row equation, source class, indirect cost rate, top-line claim, or
 * narrative claim disagrees with the schedule.
 */
export function computeStructuredBudgetTotals(
  schedule: StructuredBudgetSchedule,
): StructuredBudgetRollupResult {
  const discrepancies: StructuredBudgetDiscrepancy[] = [];
  const categorySubtotals: Record<BudgetScheduleCategory, StructuredBudgetSubtotal> = {
    personnel: emptySubtotal(),
    fringe: emptySubtotal(),
    program_direct: emptySubtotal(),
    equipment: emptySubtotal(),
    indirect_nicra: emptySubtotal(),
    other: emptySubtotal(),
  };
  const directSubtotal = emptySubtotal();
  const indirectSubtotal = emptySubtotal();
  const grandTotals = emptySubtotal();

  for (const row of schedule.lines) {
    const fields: ReadonlyArray<readonly [string, number]> = [
      ['requestedCents', row.requestedCents],
      ['committedMatchCents', row.committedMatchCents],
      ['pendingOtherCents', row.pendingOtherCents],
      ['totalCents', row.totalCents],
    ];
    let rowIntsValid = true;
    for (const [fieldName, val] of fields) {
      if (!isNonNegativeSafeInt(val)) {
        rowIntsValid = false;
        discrepancies.push({
          code: 'invalid_integer_cents',
          lineId: row.id,
          target: fieldName,
          expectedCents: null,
          actualCents: typeof val === 'number' && Number.isFinite(val) ? val : null,
          message: `Line "${row.label}" (${row.id}) field ${fieldName} must be a non-negative safe integer in cents.`,
        });
      }
    }

    if (row.sourceClass === 'tax_filing_990') {
      if (!isValidTaxYear(row.taxYear)) {
        discrepancies.push({
          code: 'missing_990_tax_year',
          lineId: row.id,
          expectedCents: null,
          actualCents: rowIntsValid ? row.totalCents : null,
          message: `Line "${row.label}" (${row.id}) cites tax_filing_990 without a four-digit taxYear.`,
        });
      }
      discrepancies.push({
        code: 'disallowed_990_source',
        lineId: row.id,
        expectedCents: 0,
        actualCents: rowIntsValid ? row.totalCents : null,
        message: `Line "${row.label}" (${row.id}) cites IRS Form 990 tax-filing figures, which cannot back an operating budget schedule.`,
      });
    }

    if (!rowIntsValid) continue;

    const expectedRowTotal = row.requestedCents + row.committedMatchCents + row.pendingOtherCents;
    if (!Number.isSafeInteger(expectedRowTotal)) {
      discrepancies.push({
        code: 'invalid_integer_cents',
        lineId: row.id,
        target: 'totalCents',
        expectedCents: null,
        actualCents: row.totalCents,
        message: `Line "${row.label}" (${row.id}) component cents overflow Number.MAX_SAFE_INTEGER.`,
      });
      continue;
    }

    if (row.totalCents !== expectedRowTotal) {
      discrepancies.push({
        code: 'row_total_mismatch',
        lineId: row.id,
        expectedCents: expectedRowTotal,
        actualCents: row.totalCents,
        message: `Line "${row.label}" (${row.id}) totalCents (${row.totalCents}) does not equal requestedCents + committedMatchCents + pendingOtherCents (${expectedRowTotal}).`,
      });
    }

    const cat: BudgetScheduleCategory = isBudgetScheduleCategory(row.category)
      ? row.category
      : 'other';
    const okCat = addToSubtotal(
      categorySubtotals[cat],
      row.requestedCents,
      row.committedMatchCents,
      row.pendingOtherCents,
    );
    const okGroup =
      cat === 'indirect_nicra'
        ? addToSubtotal(
            indirectSubtotal,
            row.requestedCents,
            row.committedMatchCents,
            row.pendingOtherCents,
          )
        : addToSubtotal(
            directSubtotal,
            row.requestedCents,
            row.committedMatchCents,
            row.pendingOtherCents,
          );
    const okGrand = addToSubtotal(
      grandTotals,
      row.requestedCents,
      row.committedMatchCents,
      row.pendingOtherCents,
    );
    if (!okCat || !okGroup || !okGrand) {
      discrepancies.push({
        code: 'invalid_integer_cents',
        lineId: row.id,
        target: 'grandTotals',
        expectedCents: null,
        actualCents: null,
        message: `Budget schedule rollup overflowed safe integer cents at line "${row.label}" (${row.id}).`,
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
    const expectedIndirectCents = Math.round((directSubtotal.requestedCents * rateBps) / 10_000);
    if (Math.abs(indirectSubtotal.requestedCents - expectedIndirectCents) > 1) {
      discrepancies.push({
        code: 'indirect_rate_mismatch',
        target: 'indirect_nicra',
        expectedCents: expectedIndirectCents,
        actualCents: indirectSubtotal.requestedCents,
        message: `Indirect requested cents (${indirectSubtotal.requestedCents}) disagree with declared indirect rate (${(rateBps / 100).toFixed(2)}% of ${directSubtotal.requestedCents} direct requested cents = ${expectedIndirectCents}).`,
      });
    }
  }

  if (schedule.claimedTopLine) {
    const topChecks: ReadonlyArray<readonly [string, number | null | undefined, number]> = [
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
    ];
    for (const [target, claimed, expected] of topChecks) {
      if (claimed != null && claimed !== expected) {
        discrepancies.push({
          code: 'top_line_mismatch',
          target,
          expectedCents: expected,
          actualCents: claimed,
          message: `Claimed top-line ${target} (${claimed}) disagrees with schedule rollup (${expected}).`,
        });
      }
    }
  }

  for (const claim of schedule.narrativeClaims ?? []) {
    const expected = resolveNarrativeTargetCents(
      claim.target,
      categorySubtotals,
      directSubtotal,
      indirectSubtotal,
      grandTotals,
    );
    if (claim.claimedCents !== expected) {
      discrepancies.push({
        code: 'narrative_mismatch',
        sectionId: claim.sectionId,
        target: claim.target,
        expectedCents: expected,
        actualCents: claim.claimedCents,
        quote: claim.quote,
        message: `Narrative section "${claim.sectionId}" claims ${claim.claimedCents} cents for ${claim.target}, but schedule rollup is ${expected} cents.`,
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

function resolveNarrativeTargetCents(
  target: NarrativeClaimTarget,
  categories: Record<BudgetScheduleCategory, StructuredBudgetSubtotal>,
  direct: StructuredBudgetSubtotal,
  indirect: StructuredBudgetSubtotal,
  grand: StructuredBudgetSubtotal,
): number {
  switch (target) {
    case 'total_requested':
      return grand.requestedCents;
    case 'total_project':
      return grand.totalCents;
    case 'committed_match':
      return grand.committedMatchCents;
    case 'pending_other':
      return grand.pendingOtherCents;
    case 'direct_subtotal':
      return direct.requestedCents;
    case 'indirect':
      return indirect.requestedCents;
    default:
      return categories[target].requestedCents;
  }
}
