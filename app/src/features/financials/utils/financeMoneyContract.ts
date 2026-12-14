export type FinanceCurrencyScale = 0 | 2 | 3 | 4;
export type FinanceCurrencyEvidence =
  'provider_record' | 'manual_entry' | 'source_configuration' | 'unknown' | null;
export type FinanceRecordKind =
  'transaction' | 'payable' | 'request' | 'receipt' | 'balance' | 'commitment' | 'allocation';

export interface FinanceAmountContract {
  readonly persistedUnit: 'major' | 'fixed_hundredths';
  readonly persistedScale: 0 | 2;
  readonly storedFractionDigits: 0 | 2;
  readonly minStorageUnits: string;
  readonly maxStorageUnits: string;
  readonly kind: FinanceRecordKind;
}

function major(precision: number, kind: FinanceRecordKind): FinanceAmountContract {
  const maximum = '9'.repeat(precision);
  return Object.freeze({
    persistedUnit: 'major',
    persistedScale: 0,
    storedFractionDigits: 2,
    minStorageUnits: `-${maximum}`,
    maxStorageUnits: maximum,
    kind,
  });
}

function hundredths(kind: FinanceRecordKind): FinanceAmountContract {
  return Object.freeze({
    persistedUnit: 'fixed_hundredths',
    persistedScale: 2,
    storedFractionDigits: 0,
    minStorageUnits: '-2147483648',
    maxStorageUnits: '2147483647',
    kind,
  });
}

export const FINANCE_AMOUNT_CONTRACTS = Object.freeze({
  'financial_transactions.amount': major(12, 'transaction'),
  'vendor_invoices.amount': hundredths('payable'),
  'expense_requests.amount': hundredths('request'),
  'donations.amount': major(10, 'receipt'),
  'financial_accounts.balance': major(14, 'balance'),
  'plaid_accounts.balance_current': major(15, 'balance'),
  'pledges.total_amount': major(16, 'commitment'),
  'pledges.received_amount': major(16, 'commitment'),
  'pledges.balance_amount': major(16, 'commitment'),
  'pledges.present_value': major(16, 'commitment'),
  'pledge_installments.amount': major(16, 'commitment'),
  'pledge_installments.received_amount': major(16, 'commitment'),
  'payroll_allocations.gross_amount': major(18, 'allocation'),
});
export type FinanceMoneySource = keyof typeof FINANCE_AMOUNT_CONTRACTS;

export interface FinanceMoneyInput {
  readonly id: string;
  readonly nonprofitId: string;
  readonly sourceReadId: string;
  readonly sourceField: FinanceMoneySource;
  readonly amount: unknown;
  readonly currency: unknown;
  readonly currencyEvidence: FinanceCurrencyEvidence;
  readonly sourceSystem: string | null;
  readonly sourceRecordId: string | null;
  readonly effectiveDate: string | null;
}

export type FinanceMoneyIssue =
  | 'invalid_source'
  | 'missing_lineage'
  | 'invalid_amount'
  | 'unsafe_number'
  | 'storage_precision'
  | 'storage_range'
  | 'currency_unknown'
  | 'currency_unsupported'
  | 'currency_evidence_missing'
  | 'currency_precision'
  | 'unsafe_amount';

export interface FinanceMoneyValue {
  readonly status: 'known' | 'withheld';
  readonly source: FinanceMoneyInput;
  readonly contract: FinanceAmountContract | null;
  readonly amountMinor: number | null;
  readonly currency: string | null;
  readonly currencyScale: FinanceCurrencyScale | null;
  readonly issues: readonly FinanceMoneyIssue[];
}
