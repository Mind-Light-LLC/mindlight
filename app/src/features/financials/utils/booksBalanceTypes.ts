/**
 * Shared types for the canonical financial mapping and 4-invariant balance engine.
 */
export type LedgerSourceRole = 'gl' | 'bank' | 'processor' | 'manual';

export interface BalanceTxnInput {
  id: string;
  source?: string | null;
  transaction_type?: string | null;
  transaction_date?: string | null;
  amount?: number | string | null;
  vendor_name?: string | null;
  description?: string | null;
  category?: string | null;
  function_type?: string | null;
  fund_type?: string | null;
  program_id?: string | null;
  program_area?: string | null;
  receipt_url?: string | null;
  match_kind?: string | null;
  status?: string | null;
}

export interface TrialBalanceLineInput {
  account_name?: string | null;
  debit?: number | string | null;
  credit?: number | string | null;
}

export interface FundBalanceInput {
  id?: string;
  name?: string | null;
  restriction_type?: string | null;
  balance?: number | string | null;
  current_balance?: number | string | null;
}

export type InvariantStatus = 'pass' | 'warn' | 'fail' | 'needs_data';

export interface BalanceInvariantCheck {
  id: 'trial_balance' | 'bank_book_dedup' | 'restricted_backing' | 'cpa_coding';
  label: string;
  status: InvariantStatus;
  metric: string;
  detail: string;
}

export interface BankBookOverlapResult {
  matchedPairs: number;
  unmatchedBankCount: number;
  deduplicatedCount: number;
  duplicateBankIds: ReadonlySet<string>;
  deduplicatedTransactions: BalanceTxnInput[];
}

export interface FunctionalCoverageSummary {
  totalExpenses: number;
  taggedExpenses: number;
  coveragePct: number;
  meetsThreshold: boolean;
  program: number;
  management: number;
  fundraising: number;
  uncodedCount: number;
  missingReceiptsCount: number;
}

export interface BooksBalanceSummary {
  connectedSources: string[];
  hasGlSource: boolean;
  hasBankSource: boolean;
  passingCount: number;
  totalChecks: number;
  trialBalanceVariance: number | null;
  totalDebit: number;
  totalCredit: number;
  overlap: BankBookOverlapResult;
  functional: FunctionalCoverageSummary;
  restrictedTotal: number;
  bankCashBalance: number | null;
  invariants: readonly BalanceInvariantCheck[];
  cpaReady: boolean;
}

export interface EvaluateBooksBalanceInput {
  transactions: readonly BalanceTxnInput[];
  trialBalanceLines?: readonly TrialBalanceLineInput[];
  funds?: readonly FundBalanceInput[];
  bankCashBalance?: number | null;
  connectedProviders?: readonly string[];
  receiptThresholdDollars?: number;
}
