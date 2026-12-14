/** Wave B/E: Inbox match payloads for financial_transactions. */

export type MatchKind =
  'vendor_invoice' | 'recurring_expense' | 'payroll_period' | 'expense_request';

export type MatchTarget =
  | { kind: 'vendor_invoice'; vendor_invoice_id: string }
  | { kind: 'recurring_expense'; recurring_expense_id: string }
  | { kind: 'payroll_period'; period_start: string; period_end: string }
  | { kind: 'expense_request'; expense_request_id: string };

export type MatchColumnPatch = {
  match_kind: MatchKind | null;
  matched_vendor_invoice_id: string | null;
  matched_recurring_expense_id: string | null;
  matched_payroll_period_start: string | null;
  matched_payroll_period_end: string | null;
  matched_expense_request_id: string | null;
  matched_at: string | null;
};

export const CLEAR_MATCH_PATCH: MatchColumnPatch = {
  match_kind: null,
  matched_vendor_invoice_id: null,
  matched_recurring_expense_id: null,
  matched_payroll_period_start: null,
  matched_payroll_period_end: null,
  matched_expense_request_id: null,
  matched_at: null,
};

export function isTransactionMatched(txn: {
  match_kind?: string | null;
  matched_at?: string | null;
  matched_vendor_invoice_id?: string | null;
  matched_recurring_expense_id?: string | null;
  matched_payroll_period_start?: string | null;
  matched_expense_request_id?: string | null;
}): boolean {
  return Boolean(
    (txn.match_kind && String(txn.match_kind).trim()) ||
    txn.matched_at ||
    txn.matched_vendor_invoice_id ||
    txn.matched_recurring_expense_id ||
    txn.matched_payroll_period_start ||
    txn.matched_expense_request_id,
  );
}

export function buildMatchPatch(
  target: MatchTarget,
  matchedAt = new Date().toISOString(),
): MatchColumnPatch {
  if (target.kind === 'vendor_invoice') {
    const id = String(target.vendor_invoice_id || '').trim();
    if (!id) throw new Error('Choose an invoice to match');
    return {
      ...CLEAR_MATCH_PATCH,
      match_kind: 'vendor_invoice',
      matched_vendor_invoice_id: id,
      matched_at: matchedAt,
    };
  }
  if (target.kind === 'recurring_expense') {
    const id = String(target.recurring_expense_id || '').trim();
    if (!id) throw new Error('Choose an overhead line to match');
    return {
      ...CLEAR_MATCH_PATCH,
      match_kind: 'recurring_expense',
      matched_recurring_expense_id: id,
      matched_at: matchedAt,
    };
  }
  if (target.kind === 'expense_request') {
    const id = String(target.expense_request_id || '').trim();
    if (!id) throw new Error('Choose an approved expense request to match');
    return {
      ...CLEAR_MATCH_PATCH,
      match_kind: 'expense_request',
      matched_expense_request_id: id,
      matched_at: matchedAt,
    };
  }
  const start = String(target.period_start || '').trim();
  const end = String(target.period_end || '').trim();
  if (!start || !end) throw new Error('Choose a payroll period to match');
  if (end < start) throw new Error('Payroll period end must be on or after start');
  return {
    ...CLEAR_MATCH_PATCH,
    match_kind: 'payroll_period',
    matched_payroll_period_start: start,
    matched_payroll_period_end: end,
    matched_at: matchedAt,
  };
}

export function matchSummaryLabel(txn: {
  match_kind?: string | null;
  matched_payroll_period_start?: string | null;
  matched_payroll_period_end?: string | null;
}): string | null {
  if (!txn.match_kind) return null;
  if (txn.match_kind === 'vendor_invoice') return 'Matched to invoice';
  if (txn.match_kind === 'recurring_expense') return 'Matched to overhead';
  if (txn.match_kind === 'expense_request') return 'Matched to expense request';
  if (txn.match_kind === 'payroll_period') {
    const start = txn.matched_payroll_period_start ?? '';
    const end = txn.matched_payroll_period_end ?? '';
    return start && end ? `Matched to payroll ${start} → ${end}` : 'Matched to payroll period';
  }
  return 'Matched';
}

export type PayrollPeriodOption = {
  period_start: string;
  period_end: string;
  label: string;
};

export function distinctPayrollPeriods(
  rows: readonly {
    period_start?: string | null;
    period_end?: string | null;
    deleted_at?: string | null;
  }[],
): PayrollPeriodOption[] {
  const seen = new Set<string>();
  const out: PayrollPeriodOption[] = [];
  for (const row of rows) {
    if (row.deleted_at) continue;
    const start = String(row.period_start ?? '').trim();
    const end = String(row.period_end ?? '').trim();
    if (!start || !end) continue;
    const key = `${start}|${end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ period_start: start, period_end: end, label: `${start} → ${end}` });
  }
  return out.sort((a, b) => b.period_start.localeCompare(a.period_start));
}
