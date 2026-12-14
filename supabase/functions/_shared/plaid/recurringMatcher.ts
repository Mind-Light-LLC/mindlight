/**
 * Plaid transaction normalization and deterministic recurring-expense matcher.
 *
 * `recurring_expenses.amount` is stored in integer cents on Postgres, whereas
 * `financial_transactions.amount` is stored in major currency units (dollars).
 * When a synced outgoing expense matches a recurring obligation's quoted
 * provider (or normalized title tokens) within a 15% / $25 tolerance, we stamp
 * `match_kind = 'recurring_expense'` and `matched_recurring_expense_id` so the
 * Recurring Expenses card reflects outgoing payments automatically.
 */
import { sourceCurrencyFields, sourceMajorAmount } from '../finance/sourceCurrency.ts';

export interface PlaidPersonalFinanceCategory {
  primary?: string;
  detailed?: string;
}

export interface RawPlaidTransaction {
  amount?: unknown;
  category?: string[] | null;
  personal_finance_category?: PlaidPersonalFinanceCategory | null;
  transaction_id?: string;
  transaction_type?: string;
  authorized_date?: string;
  date?: string;
  iso_currency_code?: string | null;
  name?: string;
  merchant_name?: string | null;
  account_id?: string;
  payment_channel?: string;
  location?: { city?: string; region?: string } | null;
  pending?: boolean;
}

const PRIMARY_CATEGORIES: Readonly<Record<string, string>> = {
  INCOME: 'Revenue',
  TRANSFER_IN: 'Transfers',
  TRANSFER_OUT: 'Transfers',
  RENT_AND_UTILITIES: 'Occupancy',
  TRANSPORTATION: 'Travel',
  FOOD_AND_DRINK: 'Meals & Entertainment',
  GENERAL_MERCHANDISE: 'Equipment & Supplies',
  GENERAL_SERVICES: 'Equipment & Supplies',
  PERSONAL_CARE: 'Operations',
  ENTERTAINMENT: 'Events',
  LOAN_PAYMENTS: 'Debt Service',
  BANK_FEES: 'Bank Fees',
  GOVERNMENT_AND_NON_PROFIT: 'Programs',
  MEDICAL: 'Insurance & Benefits',
};

const DETAILED_RULES: ReadonlyArray<readonly [readonly string[], string]> = [
  [['PAYROLL', 'SALARY'], 'Salaries'],
  [['INSURANCE'], 'Insurance & Benefits'],
  [['OFFICE', 'SUPPLIES'], 'Office Supplies'],
  [['SUBSCRIPT', 'SOFTWARE'], 'Technology'],
  [['LEGAL', 'ACCOUNTING'], 'Professional Fees'],
  [['MARKETING', 'ADVERTIS'], 'Fundraising'],
  [['DONATION', 'CHARIT'], 'Donations'],
];

const LEGACY_RULES: ReadonlyArray<readonly [readonly string[], string]> = [
  [['payroll'], 'Salaries'],
  [['rent', 'utilities'], 'Occupancy'],
  [['travel'], 'Travel'],
  [['food', 'restaurant'], 'Meals & Entertainment'],
  [['office', 'supplies'], 'Office Supplies'],
  [['insurance'], 'Insurance & Benefits'],
  [['transfer'], 'Transfers'],
  [['payment', 'deposit'], 'Revenue'],
  [['interest'], 'Interest Income'],
  [['service'], 'Professional Fees'],
  [['tax'], 'Taxes'],
];

export function mapPlaidCategory(
  plaidCategories: string[] | null,
  personalFinanceCategory: PlaidPersonalFinanceCategory | null | undefined,
): string {
  if (personalFinanceCategory?.primary) {
    const primary = personalFinanceCategory.primary.toUpperCase();
    if (PRIMARY_CATEGORIES[primary]) return PRIMARY_CATEGORIES[primary];
    const detailed = (personalFinanceCategory.detailed || '').toUpperCase();
    const hit = DETAILED_RULES.find(([keys]) => keys.some((k) => detailed.includes(k)));
    if (hit) return hit[1];
  }
  const top = plaidCategories?.[0]?.toLowerCase() ?? '';
  if (top) {
    const hit = LEGACY_RULES.find(([keys]) => keys.some((k) => top.includes(k)));
    if (hit) return hit[1];
  }
  return 'General Expenses';
}

export function getTransactionType(
  amount: number,
  plaidCategories: string[] | null | undefined,
  personalFinanceCategory: PlaidPersonalFinanceCategory | null | undefined,
): string {
  if (personalFinanceCategory?.primary) {
    const primary = personalFinanceCategory.primary.toUpperCase();
    if (primary === 'TRANSFER_IN' || primary === 'TRANSFER_OUT') return 'transfer';
  }
  if (plaidCategories?.some((category) => category.toLowerCase().includes('transfer')))
    return 'transfer';
  if (amount < 0) return 'income';
  return 'expense';
}

export function normalizePlaidTransaction(
  txn: RawPlaidTransaction,
  nonprofitId: string,
  connectorId: string | null,
  institutionName: string | null,
) {
  const amount = sourceMajorAmount(txn.amount);
  const txnType = getTransactionType(amount, txn.category ?? null, txn.personal_finance_category);

  return {
    nonprofit_id: nonprofitId,
    source: 'plaid',
    external_id: txn.transaction_id,
    external_type: txn.transaction_type || 'transaction',
    transaction_type: txnType,
    transaction_date: txn.authorized_date || txn.date,
    amount: amount === 0 ? 0 : -amount,
    ...sourceCurrencyFields(txn.iso_currency_code ?? null, 'iso_currency_code'),
    raw_data: { source_amount: txn.amount, source_currency: txn.iso_currency_code ?? null },
    description: txn.name || txn.merchant_name || 'Bank transaction',
    category: mapPlaidCategory(txn.category ?? null, txn.personal_finance_category),
    account_name: institutionName || 'Bank Account',
    account_id: txn.account_id,
    vendor_name: txn.merchant_name || txn.name || null,
    fund_type: 'unrestricted',
    connector_id: connectorId,
    memo:
      [
        txn.merchant_name && txn.merchant_name !== txn.name
          ? `Merchant: ${txn.merchant_name}`
          : null,
        txn.payment_channel ? `Channel: ${txn.payment_channel}` : null,
        txn.location?.city ? `Location: ${txn.location.city}, ${txn.location.region || ''}` : null,
      ]
        .filter(Boolean)
        .join(' | ') || null,
    status: txn.pending ? 'pending' : 'synced',
  };
}

export interface RecurringExpenseCandidate {
  id: string;
  name: string;
  /** Integer cents in `public.recurring_expenses`. */
  amount: number;
  frequency?: string | null;
  category?: string | null;
  due_day?: number | null;
  notes?: string | null;
  status?: string | null;
}

export interface NormalizedPlaidExpense {
  transaction_type: string;
  amount: number;
  vendor_name?: string | null;
  description?: string | null;
  category?: string | null;
  match_kind?: string | null;
  matched_recurring_expense_id?: string | null;
  matched_at?: string | null;
}

interface RecurringQueryBuilder {
  select: (cols: string) => RecurringQueryBuilder;
  eq: (col: string, val: string) => Promise<{ data: unknown; error: { message?: string } | null }>;
}

export interface RecurringReaderClient {
  from: (table: string) => RecurringQueryBuilder;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'pool',
  'general',
  'inc',
  'llc',
  'corp',
  'company',
  'services',
  'service',
  'payment',
  'ach',
  'debit',
  'pos',
  'monthly',
  'annual',
  'program',
  'admin',
  'staff',
  'gl',
]);

/** Extract `Provider: <name>` from structured `recurring_expenses.notes` if present. */
export function extractRecurringProvider(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const match = /(?:^|\|)\s*Provider:\s*([^|\n]+)/i.exec(notes);
  const value = match?.[1]?.trim() ?? '';
  return value.length > 0 ? value : null;
}

function tokenize(input: string | null | undefined): string[] {
  if (!input) return [];
  return input
    .toLowerCase()
    .replace(/\(gl\s*\d+[^)]*\)/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(/\s+/)
    .filter((tok) => tok.length >= 3 && !STOP_WORDS.has(tok) && !/^\d+$/.test(tok));
}

function providerScore(
  txnTextLower: string,
  txnTokens: ReadonlySet<string>,
  candidate: RecurringExpenseCandidate,
): number {
  const provider = extractRecurringProvider(candidate.notes);
  if (provider) {
    const cleanProvider = provider.toLowerCase().trim();
    if (cleanProvider.length >= 3 && txnTextLower.includes(cleanProvider)) return 4;
    const providerTokens = tokenize(provider);
    const hits = providerTokens.filter((tok) => txnTokens.has(tok)).length;
    if (hits > 0) return 2 + hits;
  }

  const nameTokens = tokenize(candidate.name);
  const nameHits = nameTokens.filter((tok) => txnTokens.has(tok)).length;
  if (nameHits >= 2) return 2 + nameHits;
  if (nameHits === 1 && nameTokens.length === 1) return 2;
  return 0;
}

export function matchPlaidExpenseToRecurring(
  txn: NormalizedPlaidExpense,
  candidates: readonly RecurringExpenseCandidate[],
): RecurringExpenseCandidate | null {
  if (txn.transaction_type !== 'expense') return null;
  if (txn.matched_recurring_expense_id) return null;

  const txnDollars = Math.abs(Number(txn.amount));
  if (!Number.isFinite(txnDollars) || txnDollars <= 0) return null;

  const combinedText = `${txn.vendor_name ?? ''} ${txn.description ?? ''}`.toLowerCase();
  const txnTokens = new Set(tokenize(combinedText));
  if (txnTokens.size === 0 && combinedText.trim().length === 0) return null;

  let best: { candidate: RecurringExpenseCandidate; score: number; relDiff: number } | null = null;

  for (const candidate of candidates) {
    const status = (candidate.status ?? 'active').toLowerCase();
    if (status !== 'active') continue;
    const expectedDollars = Number(candidate.amount) / 100;
    if (!Number.isFinite(expectedDollars) || expectedDollars <= 0) continue;

    const textScore = providerScore(combinedText, txnTokens, candidate);
    if (textScore <= 0) continue;

    const absDiff = Math.abs(txnDollars - expectedDollars);
    const tolerance = Math.max(25, expectedDollars * 0.15);
    if (absDiff > tolerance) continue;

    const relDiff = absDiff / expectedDollars;
    if (!best || textScore > best.score || (textScore === best.score && relDiff < best.relDiff)) {
      best = { candidate, score: textScore, relDiff };
    }
  }

  return best?.candidate ?? null;
}

export function attachRecurringMatches<T extends NormalizedPlaidExpense>(
  rows: readonly T[],
  candidates: readonly RecurringExpenseCandidate[],
  matchedAtIso: string = new Date().toISOString(),
): T[] {
  if (candidates.length === 0) return [...rows];
  return rows.map((row) => {
    const matched = matchPlaidExpenseToRecurring(row, candidates);
    if (!matched) return row;
    return {
      ...row,
      match_kind: 'recurring_expense',
      matched_recurring_expense_id: matched.id,
      matched_at: matchedAtIso,
    };
  });
}

export async function fetchActiveRecurringExpenses(
  supabase: RecurringReaderClient,
  nonprofitId: string,
): Promise<RecurringExpenseCandidate[]> {
  try {
    const { data, error } = await supabase
      .from('recurring_expenses')
      .select('id, name, amount, frequency, category, due_day, notes, status')
      .eq('nonprofit_id', nonprofitId);
    if (error || !Array.isArray(data)) return [];
    return (data as RecurringExpenseCandidate[]).filter(
      (row) => (row.status ?? 'active').toLowerCase() === 'active',
    );
  } catch {
    return [];
  }
}
