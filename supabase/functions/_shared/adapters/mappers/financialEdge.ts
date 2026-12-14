/**
 * Financial Edge NXT (Blackbaud SKY "General Ledger" API) -> canonical rows.
 *
 * Pure and unit-tested (tests/financial-edge-mapper.test.ts), independent of
 * transport and OAuth, so the mapping can be argued with before the adapter is
 * pointed at a customer tenant. Same contract as crmMappers.ts and trialBalance.ts.
 *
 * SHAPES ARE FROM BLACKBAUD'S PUBLISHED OPERATION EXAMPLES, NOT FROM A LIVE TENANT.
 * Every field name below was read on 2026-08-04 out of the response examples the
 * SKY developer portal serves for API `56eb17a0a9db9516c46bff6f` (General Ledger),
 * which is the same payload its console replays. That is real evidence about shape
 * and it is NOT evidence that a given customer's data populates those fields. What
 * a live tenant still has to settle is listed in docs/integrations/BLACKBAUD_PORT_MAP.md.
 *
 * Two things here are worth knowing before changing anything:
 *
 * 1. THE ACCOUNT NUMBER IS NOT A FIXED FORMAT. `01-1000-00` is one tenant's
 *    layout. `/accounts/structure` returns the segments (Fund / Account code /
 *    Department / ...) with their order and widths, and a different client can
 *    reorder them, resize them, or add more. Slicing a hardcoded offset out of
 *    the account number is the single easiest way to produce a connector that
 *    works on the demo tenant and silently mis-buckets every real one.
 *
 * 2. FINANCIAL EDGE ALREADY KNOWS WHAT WE OTHERWISE GUESS. Every account and
 *    every distribution carries a `class` ("Unrestricted Net Assets",
 *    "Temporarily Restricted Net Assets"), and `/accounts/codes` carries a real
 *    `category` ("Asset", "Revenue", "Expense"). So restricted-vs-unrestricted
 *    and expense-vs-revenue are DERIVED here, not guessed, and they are recorded
 *    as `classification_source: 'provider'`. Only the 990 functional class
 *    (program / management / fundraising) stays a proposal, because Financial
 *    Edge does not carry that concept in a fixed place.
 */
import { money, rec, str } from './canonical.ts';
import { FUNDRAISING, MANAGEMENT } from './accountClassifier.ts';

export type FundType = 'restricted' | 'unrestricted';
export type FunctionType = 'program' | 'management' | 'fundraising';
/** The only two values `financial_transactions.transaction_type` holds on prod. */
export type LedgerDirection = 'expense' | 'income';

export interface AccountSegment {
  /** "Fund", "Account code", "Department", "Division", ... as the tenant named it. */
  type: string;
  length: number;
  sequence: number;
}

export interface AccountCode {
  value: string;
  category: string;
  accountClass: string | null;
  isContra: boolean;
  description: string | null;
}

export interface FeClassification {
  fundType: FundType;
  functionType: FunctionType | null;
  /** 'provider' when Financial Edge stated it; 'phil_proposed' when we inferred it. */
  source: 'provider' | 'phil_proposed';
  rationale: string;
  confidence: 'high' | 'low';
}

export interface CanonicalGlAccount {
  external_id: string;
  account_number: string | null;
  name: string;
  /** The `category` off `/accounts/codes`: Asset, Liability, Revenue, Expense, ... */
  category: string | null;
  account_class: string | null;
  fund_segment: string | null;
  department_segment: string | null;
  is_active: boolean;
  source_updated_at: string | undefined;
  classification: FeClassification;
}

export interface CanonicalGlDistribution {
  external_id: string;
  transaction_external_id: string;
  account_number: string | null;
  account_class: string | null;
  project_id: string | null;
  amount: number;
  type_code: string | null;
  post_date: string | undefined;
  reference: string | undefined;
  journal: string | undefined;
  post_status: string | undefined;
  source_updated_at: string | undefined;
}

// ── account number segmentation ───────────────────────────────────────────

/**
 * Sorted by `sequence`, because the array order is not promised to match it.
 *
 * The `separator` field each segment carries is deliberately ignored. It names
 * the character ("Hyphen") rather than emitting it, so honoring it would mean
 * maintaining a lookup table of Blackbaud's separator vocabulary and guessing at
 * any name not in it. `segmentValue` splits on any non-alphanumeric run instead,
 * which needs no table and cannot be wrong about a name it has not seen.
 */
export function parseAccountStructure(raw: unknown): AccountSegment[] {
  const rows = Array.isArray(raw) ? raw : [];
  const segments: AccountSegment[] = [];
  for (const row of rows) {
    const r = rec(row);
    const type = str(r.type);
    const length = Number(r.length);
    if (!type || !Number.isFinite(length) || length <= 0) continue;
    segments.push({ type, length, sequence: Number(r.sequence) || segments.length + 1 });
  }
  return segments.sort((a, b) => a.sequence - b.sequence);
}

/**
 * Pull one named segment out of an account number.
 *
 * Splitting on the separators is tried first because it survives a tenant whose
 * widths drift from the structure it reports. Fixed-width slicing is the
 * fallback, for numbers written without separators at all. When neither agrees
 * with the declared structure this returns null instead of a wrong substring: a
 * fund segment silently off by one character mis-files money.
 */
export function segmentValue(
  accountNumber: unknown,
  segments: AccountSegment[],
  type: string,
): string | null {
  const number = str(accountNumber);
  if (!number || segments.length === 0) return null;

  const index = segments.findIndex((s) => s.type.toLowerCase() === type.toLowerCase());
  if (index < 0) return null;

  const parts = number.split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (parts.length === segments.length) return parts[index] ?? null;

  const bare = number.replace(/[^A-Za-z0-9]/g, '');
  const expected = segments.reduce((sum, s) => sum + s.length, 0);
  if (bare.length !== expected) return null;
  const start = segments.slice(0, index).reduce((sum, s) => sum + s.length, 0);
  return bare.slice(start, start + segments[index].length) || null;
}

export function buildAccountCodeIndex(raw: unknown): Map<string, AccountCode> {
  const rows = Array.isArray(raw) ? raw : [];
  const index = new Map<string, AccountCode>();
  for (const row of rows) {
    const r = rec(row);
    const value = str(r.account_code_value);
    if (!value) continue;
    index.set(value, {
      value,
      category: str(r.category) ?? '',
      accountClass: str(r.class) ?? null,
      isContra: r.is_contra === true,
      description: str(r.description) ?? null,
    });
  }
  return index;
}

// ── classification ────────────────────────────────────────────────────────

/**
 * "Unrestricted Net Assets" CONTAINS the substring "restricted", so the negative
 * case is tested first. The same trap is called out in accountClassifier.ts and
 * in the pledge conditionality mapper; it is the third place it would have bitten.
 */
export function resolveFundType(accountClass: unknown): FundType {
  const value = (str(accountClass) ?? '').toLowerCase();
  if (value.includes('unrestricted')) return 'unrestricted';
  if (value.includes('restricted')) return 'restricted';
  return 'unrestricted';
}

export function isExpenseCategory(category: unknown): boolean {
  return (str(category) ?? '').toLowerCase().includes('expense');
}

export function isRevenueCategory(category: unknown): boolean {
  const value = (str(category) ?? '').toLowerCase();
  return value.includes('revenue') || value.includes('income');
}

const firstHit = (hay: string, needles: readonly string[]) =>
  needles.find((n) => hay.includes(n)) ?? null;

/**
 * Fund type is stated by Financial Edge. Functional class is not, so it stays a
 * proposal exactly as accountClassifier.ts argues: a guess must arrive as a
 * guess, or it becomes indistinguishable from a class a finance lead confirmed
 * and it inflates the program ratio funders judge the org on.
 */
export function classifyFinancialEdgeAccount(input: {
  accountClass?: unknown;
  category?: unknown;
  department?: unknown;
  description?: unknown;
}): FeClassification {
  const fundType = resolveFundType(input.accountClass);
  const statedClass = str(input.accountClass);

  if (!isExpenseCategory(input.category)) {
    const category = str(input.category) ?? 'This account';
    return {
      fundType,
      functionType: null,
      source: 'provider',
      rationale: statedClass
        ? `Financial Edge reports this as ${category} with class "${statedClass}", so it carries no functional class.`
        : `Financial Edge reports this as ${category}, so it carries no functional class.`,
      confidence: 'high',
    };
  }

  const hay = `${str(input.department) ?? ''} ${str(input.description) ?? ''}`.toLowerCase();

  const fr = firstHit(hay, FUNDRAISING);
  if (fr) {
    return {
      fundType,
      functionType: 'fundraising',
      source: 'phil_proposed',
      rationale: `The department or account name mentions "${fr}", which usually means fundraising.`,
      confidence: 'high',
    };
  }

  const mg = firstHit(hay, MANAGEMENT);
  if (mg) {
    return {
      fundType,
      functionType: 'management',
      source: 'phil_proposed',
      rationale: `The department or account name mentions "${mg}", which usually means management and general.`,
      confidence: 'high',
    };
  }

  return {
    fundType,
    functionType: 'program',
    source: 'phil_proposed',
    rationale:
      'No fundraising or admin signal in the department or account name, so this is assumed to be program spending. Worth checking: assuming program inflates your program ratio.',
    confidence: 'low',
  };
}

// ── record mappers ────────────────────────────────────────────────────────

export function mapFinancialEdgeAccount(
  raw: unknown,
  ctx: { segments: AccountSegment[]; codes: Map<string, AccountCode> },
): CanonicalGlAccount {
  const r = rec(raw);
  const accountNumber = str(r.account_number) ?? null;
  const codeSegment = segmentValue(accountNumber, ctx.segments, 'Account code');
  const code = codeSegment ? ctx.codes.get(codeSegment) : undefined;
  const department = segmentValue(accountNumber, ctx.segments, 'Department');
  const description = str(r.description);

  // The account's own `class` wins over the account code's, because a tenant may
  // override the code default on an individual account.
  const accountClass = str(r.class) ?? code?.accountClass ?? null;

  return {
    external_id: str(r.account_id) ?? accountNumber ?? '',
    account_number: accountNumber,
    name: description ?? accountNumber ?? 'Account',
    category: code?.category || null,
    account_class: accountClass,
    fund_segment: segmentValue(accountNumber, ctx.segments, 'Fund'),
    department_segment: department,
    is_active: r.prevent_data_entry !== true,
    source_updated_at: str(r.date_modified) ?? str(r.date_added),
    classification: classifyFinancialEdgeAccount({
      accountClass,
      category: code?.category,
      department,
      description,
    }),
  };
}

export function mapFinancialEdgeDistribution(raw: unknown): CanonicalGlDistribution {
  const r = rec(raw);
  return {
    external_id: str(r.distribution_id) ?? '',
    transaction_external_id: str(r.transaction_id) ?? '',
    account_number: str(r.account_number) ?? null,
    account_class: str(r.account_class) ?? null,
    project_id: str(r.ui_project_id) ?? null,
    // The DISTRIBUTION amount, never the transaction amount. A $333.33 invoice
    // split across two projects carries 333.33 on every one of its lines; summing
    // that column would report the split gift more than once.
    amount: money(r.distribution_amount),
    type_code: str(r.type_code) ?? null,
    post_date: str(r.post_date),
    reference: str(r.reference),
    journal: str(r.journal),
    post_status: str(r.post_status),
    source_updated_at: str(r.date_modified) ?? str(r.date_added),
  };
}

/**
 * Which side of the income statement a distribution lands on, or null when it
 * lands on neither.
 *
 * `financial_transactions.transaction_type` holds only 'expense' and 'income' on
 * prod, so a balance-sheet line has no truthful value to take and is REFUSED
 * rather than flattened into one. Writing a cash or payable movement as an
 * expense would double-count every payment against the invoice it settles.
 */
export function ledgerDirection(category: unknown): LedgerDirection | null {
  if (isExpenseCategory(category)) return 'expense';
  if (isRevenueCategory(category)) return 'income';
  return null;
}

/**
 * Signed amount in the convention `financial_transactions` already uses: money
 * leaving is negative, money arriving is positive.
 *
 * ONE rule covers both sides of the income statement, which is worth stating
 * because it looks like it should need two. A credit increases revenue AND
 * reduces expense; a debit reduces revenue AND increases expense. Both of those
 * are "money in" and "money out" respectively, so the debit/credit code alone
 * fixes the sign and the revenue-versus-expense side never enters into it.
 *
 * The case this exists to get right is the reversal. A credit to an expense
 * account is a refund, and taking the absolute value there would file every
 * refund the org received as more spending.
 */
export function signedAmount(typeCode: unknown, amount: number): number {
  const isCredit = (str(typeCode) ?? '').toLowerCase() === 'credit';
  const magnitude = Math.abs(amount);
  return isCredit ? magnitude : -magnitude;
}
