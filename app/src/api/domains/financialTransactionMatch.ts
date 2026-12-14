import api from '@api/client';

export type FinancialMatchKind =
  | 'vendor_invoice'
  | 'recurring_expense'
  | 'payroll_period'
  | 'expense_request'
  | 'stripe_payout'
  | 'donation';

export type FinancialMatchTarget =
  | { kind: 'vendor_invoice'; vendor_invoice_id: string }
  | { kind: 'recurring_expense'; recurring_expense_id: string }
  | { kind: 'payroll_period'; period_start: string; period_end: string }
  | { kind: 'expense_request'; expense_request_id: string }
  | { kind: 'stripe_payout'; payout_id: string }
  | { kind: 'donation'; donation_id: string };

export interface FinancialTransactionMatchPatch {
  match_kind: FinancialMatchKind | null;
  matched_vendor_invoice_id: string | null;
  matched_recurring_expense_id: string | null;
  matched_payroll_period_start: string | null;
  matched_payroll_period_end: string | null;
  matched_expense_request_id: string | null;
  matched_payout_id: string | null;
  matched_donation_id: string | null;
  matched_at: string | null;
  reconciled_at: string | null;
  updated_at: string;
}

interface PayrollAllocationsQuery {
  select: (columns: string) => PayrollAllocationsQuery;
  eq: (column: string, value: unknown) => PayrollAllocationsQuery;
  is: (column: string, value: null) => PayrollAllocationsQuery;
  order: (column: string, options: { ascending: boolean }) => PayrollAllocationsQuery;
}

/**
 * Ledger match writes for financial_transactions across expenses, Stripe payouts,
 * and donor gifts. Kept separate from financials.ts to stay under the modularity cap.
 */
export const financialTransactionMatchApi = {
  /**
   * Link a ledger transaction to an invoice, overhead line, payroll period,
   * approved expense request, Stripe payout, or recorded donation.
   * Invoice matches mark the invoice paid; request matches mark the request reimbursed.
   */
  matchTransaction: async (transactionId: string, target: FinancialMatchTarget) => {
    const matchedAt = new Date().toISOString();
    const clear = {
      matched_vendor_invoice_id: null as string | null,
      matched_recurring_expense_id: null as string | null,
      matched_payroll_period_start: null as string | null,
      matched_payroll_period_end: null as string | null,
      matched_expense_request_id: null as string | null,
      matched_payout_id: null as string | null,
      matched_donation_id: null as string | null,
    };

    let selected: Omit<
      FinancialTransactionMatchPatch,
      'matched_at' | 'reconciled_at' | 'updated_at'
    >;
    switch (target.kind) {
      case 'vendor_invoice':
        selected = {
          ...clear,
          match_kind: 'vendor_invoice',
          matched_vendor_invoice_id: target.vendor_invoice_id,
        };
        break;
      case 'recurring_expense':
        selected = {
          ...clear,
          match_kind: 'recurring_expense',
          matched_recurring_expense_id: target.recurring_expense_id,
        };
        break;
      case 'expense_request':
        selected = {
          ...clear,
          match_kind: 'expense_request',
          matched_expense_request_id: target.expense_request_id,
        };
        break;
      case 'payroll_period':
        selected = {
          ...clear,
          match_kind: 'payroll_period',
          matched_payroll_period_start: target.period_start,
          matched_payroll_period_end: target.period_end,
        };
        break;
      case 'stripe_payout':
        selected = {
          ...clear,
          match_kind: 'stripe_payout',
          matched_payout_id: target.payout_id.trim(),
        };
        break;
      case 'donation':
        selected = {
          ...clear,
          match_kind: 'donation',
          matched_donation_id: target.donation_id.trim(),
        };
        break;
    }

    const txnRes = await api.update('financial_transactions', transactionId, {
      match_kind: selected.match_kind,
      matched_vendor_invoice_id: selected.matched_vendor_invoice_id,
      matched_recurring_expense_id: selected.matched_recurring_expense_id,
      matched_payroll_period_start: selected.matched_payroll_period_start,
      matched_payroll_period_end: selected.matched_payroll_period_end,
      matched_expense_request_id: selected.matched_expense_request_id,
      matched_payout_id: selected.matched_payout_id,
      matched_donation_id: selected.matched_donation_id,
      matched_at: matchedAt,
      reconciled_at: matchedAt,
      updated_at: matchedAt,
    } satisfies FinancialTransactionMatchPatch);
    if (txnRes.error) return txnRes;

    if (target.kind === 'vendor_invoice') {
      const invRes = await api.update('vendor_invoices', target.vendor_invoice_id, {
        status: 'paid',
        paid_date: matchedAt.split('T')[0],
        updated_at: matchedAt,
      });
      if (invRes.error) return invRes;
    }
    if (target.kind === 'expense_request') {
      const reqRes = await api.update('expense_requests', target.expense_request_id, {
        status: 'reimbursed',
        reimbursed_at: matchedAt,
        updated_at: matchedAt,
      });
      if (reqRes.error) return reqRes;
    }
    return txnRes;
  },

  /** Clear ledger match columns and reconciled_at; does not reopen a paid invoice or reimbursed request. */
  unmatchTransaction: (transactionId: string) => {
    const now = new Date().toISOString();
    return api.update('financial_transactions', transactionId, {
      match_kind: null,
      matched_vendor_invoice_id: null,
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: null,
      matched_payout_id: null,
      matched_donation_id: null,
      matched_at: null,
      reconciled_at: null,
      updated_at: now,
    } satisfies FinancialTransactionMatchPatch);
  },

  /** Payroll allocation rows used to build distinct period pickers (Wave B/D). */
  listPayrollAllocations: (nonprofitId: string) =>
    api.query('payroll_allocations', (q: PayrollAllocationsQuery) =>
      q
        .select('*')
        .eq('nonprofit_id', nonprofitId)
        .is('deleted_at', null)
        .order('period_start', { ascending: false }),
    ),
};
