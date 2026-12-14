import type { CSSProperties } from 'react';
import { colors } from '@styles/tokens';

export const fmtCents = (cents: number | null | undefined): string =>
  `$${((cents || 0) / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;

export function fmtPaymentDollars(dollars: number): string {
  const abs = Math.abs(Number(dollars) || 0);
  const hasCents = Math.abs(Math.round(abs * 100) % 100) > 0;
  return `$${abs.toLocaleString('en-US', {
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: hasCents ? 2 : 0,
  })}`;
}

export type OverheadCategoryId =
  'rent' | 'utilities' | 'insurance' | 'subscriptions' | 'payroll' | 'other';

export type OverheadFrequencyId =
  'weekly' | 'biweekly' | 'semimonthly' | 'monthly' | 'quarterly' | 'annually';

export interface OverheadCategorySpec {
  id: OverheadCategoryId;
  label: string;
  emoji: string;
  color: string;
}

export const OVERHEAD_CATEGORIES: OverheadCategorySpec[] = [
  { id: 'rent', label: 'Rent / Lease', emoji: '🏢', color: colors.info },
  { id: 'utilities', label: 'Utilities', emoji: '⚡', color: colors.warning },
  { id: 'insurance', label: 'Insurance', emoji: '🛡️', color: colors.success },
  { id: 'subscriptions', label: 'Software / Subscriptions', emoji: '💻', color: colors.gold },
  { id: 'payroll', label: 'Payroll', emoji: '👥', color: colors.success },
  { id: 'other', label: 'Other', emoji: '📦', color: 'var(--ml-color-text-muted)' },
];

export const OVERHEAD_FREQUENCIES: Array<{ id: OverheadFrequencyId; label: string }> = [
  { id: 'weekly', label: 'Weekly' },
  { id: 'biweekly', label: 'Every two weeks' },
  { id: 'semimonthly', label: 'Twice a month' },
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'annually', label: 'Annually' },
];

export function defaultFrequencyForCategory(category: string): OverheadFrequencyId {
  return category === 'payroll' ? 'biweekly' : 'monthly';
}

export function categoryConfig(category: string | null | undefined): OverheadCategorySpec {
  return OVERHEAD_CATEGORIES.find((c) => c.id === category) || OVERHEAD_CATEGORIES[5];
}

export function frequencyLabel(frequency: string | null | undefined): string {
  return OVERHEAD_FREQUENCIES.find((f) => f.id === frequency)?.label || frequency || 'Monthly';
}

export function frequencyMonthlyFactor(frequency: string | null | undefined): number {
  switch (frequency) {
    case 'weekly':
      return 52 / 12;
    case 'biweekly':
      return 26 / 12;
    case 'semimonthly':
      return 2;
    case 'quarterly':
      return 1 / 3;
    case 'annually':
      return 1 / 12;
    default:
      return 1;
  }
}

export interface RecurringExpenseRecord {
  id: string;
  nonprofit_id?: string | null;
  name: string;
  /** Stored in integer cents on `public.recurring_expenses`. */
  amount: number;
  frequency?: string | null;
  due_day?: number | null;
  category?: string | null;
  allocation_basis?: string | null;
  notes?: string | null;
  status?: string | null;
  next_due?: string | null;
  business_unit?: 'video' | 'platform' | 'general' | string | null;
  provider_name?: string | null;
  quote_reference?: string | null;
}

export interface RecurringMatchTransaction {
  id: string;
  matched_recurring_expense_id?: string | null;
  match_kind?: string | null;
  matched_at?: string | null;
  vendor_name?: string | null;
  description?: string | null;
  /** Stored in dollars on `public.financial_transactions`. */
  amount?: number | string | null;
  transaction_date?: string | null;
  transaction_type?: string | null;
  source?: string | null;
}

export interface VendorOption {
  id: string;
  name: string;
}

export interface RecurringExpenseInput {
  name: string;
  amount: number;
  frequency: string;
  due_day: number;
  category: string;
  allocation_basis: string | null;
  notes: string | null;
  status: string;
  next_due: string;
  business_unit?: 'general';
}

export interface AddExpenseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAdd: (expense: RecurringExpenseInput) => void | Promise<void>;
  onUpdate?: (id: string, updates: RecurringExpenseInput) => void | Promise<void>;
  initialExpense?: RecurringExpenseRecord | null;
  nonprofitId?: string | null;
  vendors?: readonly VendorOption[];
  category?: string;
}

export interface ParsedRecurringMetadata {
  provider: string | null;
  quote: string | null;
  notes: string;
}

const cleanPipe = (value: string | null | undefined): string =>
  (value ?? '').replace(/\|/g, '/').trim();

/**
 * Encodes provider name, contract/quote reference, and free-form notes into `notes`
 * while keeping `business_unit` strictly within its Postgres CHECK constraint.
 */
export function encodeRecurringNotes(input: {
  provider?: string | null;
  quote?: string | null;
  notes?: string | null;
}): string | null {
  const provider = cleanPipe(input.provider);
  const quote = cleanPipe(input.quote);
  const notes = (input.notes ?? '').trim();
  const parts: string[] = [];
  if (provider) parts.push(`Provider: ${provider}`);
  if (quote) parts.push(`Quote: ${quote}`);
  if (notes) parts.push(notes);
  return parts.length > 0 ? parts.join(' | ') : null;
}

/**
 * Losslessly extracts provider name, quote reference, and remaining notes from a
 * recurring expense row, preferring dedicated columns if present.
 */
export function parseRecurringMetadata(
  expense: Pick<RecurringExpenseRecord, 'notes' | 'provider_name' | 'quote_reference'>,
): ParsedRecurringMetadata {
  const directProvider =
    typeof expense.provider_name === 'string' && expense.provider_name.trim()
      ? expense.provider_name.trim()
      : null;
  const directQuote =
    typeof expense.quote_reference === 'string' && expense.quote_reference.trim()
      ? expense.quote_reference.trim()
      : null;

  let parsedProvider: string | null = null;
  let parsedQuote: string | null = null;
  const noteParts: string[] = [];

  if (typeof expense.notes === 'string' && expense.notes.trim()) {
    for (const rawSegment of expense.notes.split('|')) {
      const segment = rawSegment.trim();
      if (!segment) continue;
      const provMatch = segment.match(/^Provider:\s*(.+)$/i);
      if (provMatch && !parsedProvider) {
        parsedProvider = provMatch[1].trim();
        continue;
      }
      const quoteMatch = segment.match(/^Quote:\s*(.+)$/i);
      if (quoteMatch && !parsedQuote) {
        parsedQuote = quoteMatch[1].trim();
        continue;
      }
      noteParts.push(segment);
    }
  }

  return {
    provider: directProvider ?? parsedProvider,
    quote: directQuote ?? parsedQuote,
    notes: noteParts.join(' | ').trim(),
  };
}

/** Splits trailing `(GL 5600)` accounting codes out of display titles. */
export function splitExpenseDisplayName(rawName: string | null | undefined): {
  cleanName: string;
  glTag: string | null;
} {
  const trimmed = (rawName ?? '').trim();
  const match = trimmed.match(/^(.*?)\s*\((GL\s*[\w.-]+)\)\s*$/i);
  if (!match) return { cleanName: trimmed, glTag: null };
  return {
    cleanName: match[1].trim() || trimmed,
    glTag: match[2].trim(),
  };
}

export function matchedPaymentsForExpense(
  expenseId: string,
  transactions: readonly RecurringMatchTransaction[],
): RecurringMatchTransaction[] {
  return transactions
    .filter((txn) => txn.matched_recurring_expense_id === expenseId)
    .sort((a, b) =>
      String(b.transaction_date ?? '').localeCompare(String(a.transaction_date ?? '')),
    );
}

function shortMonthDay(isoDate: string): string {
  const clean = isoDate.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return 'this cycle';
  const [y, m, d] = clean.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function currentCyclePayment(
  expense: Pick<RecurringExpenseRecord, 'frequency'>,
  matchedPayments: readonly RecurringMatchTransaction[],
  asOf: Date = new Date(),
): { transaction: RecurringMatchTransaction; label: string } | null {
  if (matchedPayments.length === 0) return null;
  const year = asOf.getFullYear();
  const month = asOf.getMonth() + 1;
  const currentYm = `${year}-${String(month).padStart(2, '0')}`;
  const currentQuarter = Math.floor((month - 1) / 3);

  const match = matchedPayments.find((txn) => {
    const day = String(txn.transaction_date ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
    if (expense.frequency === 'annually') return day.slice(0, 4) === String(year);
    if (expense.frequency === 'quarterly') {
      const [ty, tm] = day.split('-').map(Number);
      return ty === year && Math.floor((tm - 1) / 3) === currentQuarter;
    }
    return day.slice(0, 7) === currentYm;
  });

  if (!match) return null;
  const dateLabel = shortMonthDay(String(match.transaction_date ?? ''));
  const amtLabel = fmtPaymentDollars(Math.abs(Number(match.amount) || 0));
  return { transaction: match, label: `Paid ${dateLabel} · ${amtLabel}` };
}

function significantTokens(text: string | null | undefined): string[] {
  return (text ?? '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((tok) => tok.length >= 3 && tok !== 'the' && tok !== 'and' && tok !== 'pool');
}

export function candidateBankTransactionsForExpense(
  expense: RecurringExpenseRecord,
  transactions: readonly RecurringMatchTransaction[],
  limit = 5,
): RecurringMatchTransaction[] {
  const meta = parseRecurringMetadata(expense);
  const { cleanName } = splitExpenseDisplayName(expense.name);
  const providerTokens = significantTokens(meta.provider);
  const nameTokens = significantTokens(cleanName);
  const expectedDollars = (Number(expense.amount) || 0) / 100;

  return transactions
    .filter(
      (txn) =>
        Boolean(txn.id) && txn.transaction_type === 'expense' && !txn.matched_recurring_expense_id,
    )
    .map((txn) => {
      const hay = `${txn.vendor_name ?? ''} ${txn.description ?? ''}`.toLowerCase();
      let score = 0;
      if (meta.provider && hay.includes(meta.provider.toLowerCase())) score += 120;
      for (const tok of providerTokens) {
        if (hay.includes(tok)) score += 45;
      }
      for (const tok of nameTokens) {
        if (hay.includes(tok)) score += 25;
      }
      const txnDollars = Math.abs(Number(txn.amount) || 0);
      if (expectedDollars > 0 && txnDollars > 0) {
        const diffRatio = Math.abs(txnDollars - expectedDollars) / expectedDollars;
        score += Math.max(0, 50 * (1 - Math.min(1, diffRatio)));
      }
      return { txn, score };
    })
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return String(b.txn.transaction_date ?? '').localeCompare(
        String(a.txn.transaction_date ?? ''),
      );
    })
    .slice(0, limit)
    .map((entry) => entry.txn);
}

export function calculateNextDue(dueDay: number, now: Date = new Date()): string {
  const safeDay = Number.isFinite(dueDay) && dueDay >= 1 ? dueDay : 1;
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), safeDay);
  if (thisMonth >= new Date(now.getFullYear(), now.getMonth(), now.getDate())) {
    return thisMonth.toISOString();
  }
  return new Date(now.getFullYear(), now.getMonth() + 1, safeDay).toISOString();
}

export function getDaysUntilDue(dueDay: number | null | undefined, now: Date = new Date()): number {
  const safeDay = Number.isFinite(Number(dueDay)) && Number(dueDay) >= 1 ? Number(dueDay) : 1;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thisMonth = new Date(now.getFullYear(), now.getMonth(), safeDay);
  if (thisMonth >= today) {
    return Math.ceil((Number(thisMonth) - Number(today)) / (1000 * 60 * 60 * 24));
  }
  const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, safeDay);
  return Math.ceil((Number(nextMonth) - Number(today)) / (1000 * 60 * 60 * 24));
}

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

export const cancelBtnStyle: CSSProperties = {
  padding: '0.65rem 1.5rem',
  borderRadius: '12px',
  border: '1px solid var(--ml-color-border-subtle)',
  background: 'var(--ml-color-surface-elevated)',
  fontSize: '0.85rem',
  fontWeight: 700,
  cursor: 'pointer',
  color: 'var(--text-secondary)',
};
