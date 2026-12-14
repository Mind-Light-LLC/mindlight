/**
 * Phil transaction_match typed io + pure helpers (Edge / Deno runtime).
 *
 * Stages linking a financial_transactions row to invoice / overhead / payroll
 * period. Wave B columns. Pure. No em dashes. Never moves cash.
 */

export type MatchKind = 'vendor_invoice' | 'recurring_expense' | 'payroll_period';

export const MATCH_KINDS: readonly MatchKind[] = [
  'vendor_invoice',
  'recurring_expense',
  'payroll_period',
];

export function isMatchKind(value: unknown): value is MatchKind {
  return typeof value === 'string' && (MATCH_KINDS as readonly string[]).includes(value);
}

const MATCH_VERBS: readonly string[] = [
  'match this',
  'match the',
  'match transaction',
  'match expense',
  'link this',
  'link the expense',
  'link transaction',
  'assign this payment',
  'tie this',
];

const MATCH_NOUNS: readonly string[] = [
  'invoice',
  'vendor',
  'overhead',
  'payroll',
  'recurring',
  'obligation',
  'transaction',
  'expense',
  'payment',
];

export function matchesTransactionMatchIntent(text: string): boolean {
  const lower = text.toLowerCase();
  const hasVerb = MATCH_VERBS.some((v) => lower.includes(v));
  if (!hasVerb) return false;
  return MATCH_NOUNS.some((n) => lower.includes(n));
}

export type TransactionMatchTarget =
  | { kind: 'vendor_invoice'; vendorInvoiceId: string }
  | { kind: 'recurring_expense'; recurringExpenseId: string }
  | { kind: 'payroll_period'; periodStart: string; periodEnd: string };

export interface TransactionMatchConfirmedInput {
  target: TransactionMatchTarget;
}

export interface TransactionMatchWritePayload {
  transactionId: string;
  nonprofitId: string;
  runId: string;
  target: TransactionMatchTarget;
}

export type MatchGateDecision =
  | { kind: 'missing' }
  | { kind: 'already_matched'; matchKind: string }
  | { kind: 'needs_target' }
  | { kind: 'matchable'; target: TransactionMatchTarget };

export interface MatchGateRowLike {
  id: string;
  nonprofitId: string;
  matchKind: string | null;
}

export function evaluateMatchGate(
  row: MatchGateRowLike | null,
  confirmed: TransactionMatchConfirmedInput | null,
): MatchGateDecision {
  if (!row || !row.id.trim()) return { kind: 'missing' };
  if (row.matchKind && String(row.matchKind).trim()) {
    return { kind: 'already_matched', matchKind: String(row.matchKind) };
  }
  if (!confirmed) return { kind: 'needs_target' };
  return { kind: 'matchable', target: confirmed.target };
}

export function payloadToDraftAction(
  payload: TransactionMatchWritePayload,
): Record<string, unknown> {
  const base = {
    kind: 'transaction_match',
    transactionId: payload.transactionId,
    nonprofitId: payload.nonprofitId,
    runId: payload.runId,
    matchKind: payload.target.kind,
  };
  if (payload.target.kind === 'vendor_invoice') {
    return { ...base, vendorInvoiceId: payload.target.vendorInvoiceId };
  }
  if (payload.target.kind === 'recurring_expense') {
    return { ...base, recurringExpenseId: payload.target.recurringExpenseId };
  }
  return {
    ...base,
    periodStart: payload.target.periodStart,
    periodEnd: payload.target.periodEnd,
  };
}

export function draftActionToMatchPayload(
  draftAction: Record<string, unknown> | null | undefined,
): TransactionMatchWritePayload | null {
  if (!draftAction || typeof draftAction !== 'object') return null;
  if (draftAction.kind !== 'transaction_match') return null;
  const transactionId =
    typeof draftAction.transactionId === 'string' ? draftAction.transactionId.trim() : '';
  const nonprofitId =
    typeof draftAction.nonprofitId === 'string' ? draftAction.nonprofitId.trim() : '';
  const runId = typeof draftAction.runId === 'string' ? draftAction.runId : '';
  if (!transactionId || !nonprofitId) return null;
  const matchKind = draftAction.matchKind;
  if (!isMatchKind(matchKind)) return null;
  if (matchKind === 'vendor_invoice') {
    const vendorInvoiceId =
      typeof draftAction.vendorInvoiceId === 'string' ? draftAction.vendorInvoiceId.trim() : '';
    if (!vendorInvoiceId) return null;
    return {
      transactionId,
      nonprofitId,
      runId,
      target: { kind: 'vendor_invoice', vendorInvoiceId },
    };
  }
  if (matchKind === 'recurring_expense') {
    const recurringExpenseId =
      typeof draftAction.recurringExpenseId === 'string'
        ? draftAction.recurringExpenseId.trim()
        : '';
    if (!recurringExpenseId) return null;
    return {
      transactionId,
      nonprofitId,
      runId,
      target: { kind: 'recurring_expense', recurringExpenseId },
    };
  }
  const periodStart =
    typeof draftAction.periodStart === 'string' ? draftAction.periodStart.trim() : '';
  const periodEnd = typeof draftAction.periodEnd === 'string' ? draftAction.periodEnd.trim() : '';
  if (!periodStart || !periodEnd || periodEnd < periodStart) return null;
  return {
    transactionId,
    nonprofitId,
    runId,
    target: { kind: 'payroll_period', periodStart, periodEnd },
  };
}

export function renderMatchStagedText(kind: MatchKind): string {
  if (kind === 'vendor_invoice') {
    return 'Ready to match this expense to a vendor invoice when you approve. Phil will not move any cash.';
  }
  if (kind === 'recurring_expense') {
    return 'Ready to match this expense to an overhead line when you approve. Phil will not move any cash.';
  }
  return 'Ready to match this expense to a payroll period when you approve. Phil will not cut a paycheck.';
}

export const MATCH_MISSING_TEXT =
  'I could not find that expense in this workspace. Open Spending › Inbox and pick the row to match.';

export const MATCH_ASK_TARGET_TEXT =
  'Which obligation should this expense match: a vendor invoice, an overhead line, or a payroll period? Approve after you choose.';

export const MATCH_ALREADY_TEXT =
  'That expense is already matched. Open Spending › Inbox (All spending) if you need to change it.';
