/**
 * Core Financial Interfaces and Types
 * Defines the strict boundaries for all financial operations, API responses, and hooks.
 */

export interface FinancialTransaction {
  id?: string;
  nonprofit_id: string;
  amount: number | string;
  transaction_date: string;
  transaction_type: 'expense' | 'income';
  category?: string;
  /** FK attribution when known; prefer over free-text program_area. */
  program_id?: string | null;
  /** Operational program attribution (maps to ledger columns + Phil program cost rollup). */
  program_area?: string | null;
  fund_type?: 'temporarily_restricted' | 'permanently_restricted' | 'unrestricted' | string;
  /** Ingest source: manual | plaid | stripe | quickbooks | … */
  source?: string | null;
  /** Optional grant link for restricted spend guard. */
  grant_id?: string | null;
  description?: string;
  vendor_id?: string;
  vendor_name?: string | null;
  /** Inbox match: vendor_invoice | recurring_expense | payroll_period | expense_request. */
  match_kind?:
    'vendor_invoice' | 'recurring_expense' | 'payroll_period' | 'expense_request' | string | null;
  matched_vendor_invoice_id?: string | null;
  matched_recurring_expense_id?: string | null;
  matched_payroll_period_start?: string | null;
  matched_payroll_period_end?: string | null;
  matched_expense_request_id?: string | null;
  matched_at?: string | null;
}

export interface CategoryData {
  amount: number;
  percentage: number;
}

export interface ExpenseTotals {
  thisMonth: number;
  ytd: number;
  byCategory?: Record<string, CategoryData>;
}

export interface RevenueTotals {
  thisMonth: number;
  ytd: number;
  restricted: number;
  unrestricted: number;
}

export interface CashFlowRate {
  avgMonthlyBurn: number;
  avgWeeklyBurn: number;
}

export interface Donation {
  id: string;
  nonprofit_id: string;
  amount: number | string;
  status: 'completed' | 'pending' | 'failed' | string;
  created_at: string;
  is_recurring?: boolean;
  donor_email?: string;
  donor_name?: string;
}

export interface Goal {
  target_amount: number | string;
  current_amount: number | string;
}

export interface Fund {
  type: 'unrestricted' | 'temporarily' | 'permanently' | string;
  balance: number | string;
}

export interface Grant {
  /** Only application rows carry this; `nonprofit_grants` rows never do. See `awardedAmountOf`. */
  amount_awarded?: number | string | null;
  amount_requested: number | string;
  status: 'awarded' | 'submitted' | 'pending' | 'rejected' | 'declined' | string;
}

export interface Pledge {
  id: string;
  expected_date: string;
  amount: number | string;
  status: 'paid' | 'cancelled' | 'committed' | 'pledged' | 'pending';
}
