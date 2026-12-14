/**
 * FinancialTransaction entity — ledger rows from the `financial_transactions` table.
 *
 * Unifies: the financials dashboard aggregations (src/lib/financial.ts,
 * src/features/financials/utils/programCostSnapshot.ts) and the
 * `financial_transactions` table. Internal-only: never projected to the public
 * profile. PII columns (vendor_name, customer_name, account_name, approved_by,
 * crm_contact_id, description, memo, receipt_url) are deliberately excluded.
 *
 * AMOUNT SIGN CONVENTION (verified against existing financial code):
 * `amount` is a positive magnitude (numeric(12,2)); direction comes from
 * `transactionType`. Every existing aggregator takes Math.abs(amount) and
 * filters by transaction_type === 'income' | 'expense'. Builders here follow
 * the same rule and must never double-negate.
 */

import type { BaseEntity, EntityId, ISODate, MonetaryAmount } from './types.ts';

/** Connector / origin of the row. `| string` widening for unknown connectors. */
export type FinancialTransactionSource = 'manual' | 'plaid' | 'stripe' | 'quickbooks' | string;

/** Direction of the row. Magnitude lives in `amount`; this gives the sign. */
export type FinancialTransactionType = 'income' | 'expense' | 'transfer' | string;

/**
 * Fund restriction tag. DB default is `unrestricted`; nullable column coalesces
 * to `unrestricted`. Real connector values include `temporarily_restricted`
 * and `permanently_restricted`, hence the `| string` widening.
 */
export type FinancialFundType =
  'unrestricted' | 'temporarily_restricted' | 'permanently_restricted' | 'restricted' | string;

/** Reconciliation lifecycle. DB default is `pending`. */
export type FinancialTransactionStatus = 'pending' | 'cleared' | 'reconciled' | string;

/**
 * FinancialTransaction — one typed money movement for an organization.
 * No PII: no vendor / customer / account names, no approver, no CRM contact.
 */
export type FinancialTransaction = BaseEntity & {
  nonprofitId: EntityId;
  source: FinancialTransactionSource;
  transactionType: FinancialTransactionType;
  transactionDate: ISODate;
  /** Positive magnitude; direction is `transactionType`. */
  amount: MonetaryAmount;
  category: string | null;
  fundType: FinancialFundType;
  grantId: EntityId | null;
  campaignId: EntityId | null;
  /** Denormalized free text, NOT a program_id FK. */
  programArea: string | null;
  status: FinancialTransactionStatus;
};

/** Summary projection for tool outputs (still internal-only). */
export type FinancialTransactionSummary = Pick<
  FinancialTransaction,
  'id' | 'source' | 'transactionType' | 'amount' | 'transactionDate' | 'fundType'
>;

/**
 * Restricted = fund type is set and is not `unrestricted`. A null / empty
 * fund type coalesces to `unrestricted` (DB default), never a third state.
 * Mirrors src/lib/financial.ts calculateRevenueTotals restricted/unrestricted split.
 */
export function isRestrictedFundType(fundType: string | null | undefined): boolean {
  if (typeof fundType !== 'string') return false;
  const normalized = fundType.trim().toLowerCase();
  if (!normalized) return false;
  return normalized !== 'unrestricted';
}

/** Coerce a raw value to a finite positive magnitude (mirrors the `num()`/`absAmt` pattern). */
function toMagnitude(value: MonetaryAmount): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.abs(n);
}

/** Round to cents at the aggregation boundary to avoid float drift in assertions. */
function roundCents(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Aggregated view over a set of transactions. Transfers net to zero (excluded). */
export type FinancialTransactionSummaryStats = {
  /** Income-type magnitude summed, keyed by source. */
  revenueBySource: Record<FinancialTransactionSource, MonetaryAmount>;
  /** Total income magnitude (transfers and expenses excluded). */
  totalRevenue: MonetaryAmount;
  /** Total expense magnitude (transfers and income excluded). */
  totalExpense: MonetaryAmount;
  /** Income split by restriction (null fund type counts as unrestricted). */
  restrictedRevenue: MonetaryAmount;
  unrestrictedRevenue: MonetaryAmount;
  /** Counts for coverage / sanity. */
  incomeCount: number;
  expenseCount: number;
  transferCount: number;
};

/**
 * Pure summarizer over transactions. Direction comes from `transactionType`;
 * `amount` is treated as a positive magnitude. Transfers are net-zero and
 * excluded from both revenue and expense (only counted). No DB, no network.
 */
export function summarizeFinancialTransactions(
  transactions: readonly FinancialTransaction[],
): FinancialTransactionSummaryStats {
  const revenueBySource: Record<FinancialTransactionSource, number> = {};
  let totalRevenue = 0;
  let totalExpense = 0;
  let restrictedRevenue = 0;
  let unrestrictedRevenue = 0;
  let incomeCount = 0;
  let expenseCount = 0;
  let transferCount = 0;

  for (const tx of transactions) {
    const type = (tx.transactionType ?? '').toLowerCase();
    const magnitude = toMagnitude(tx.amount);

    if (type === 'transfer') {
      transferCount += 1;
      continue;
    }

    if (type === 'expense') {
      expenseCount += 1;
      totalExpense += magnitude;
      continue;
    }

    // Default income-style row (income or any non-expense, non-transfer type).
    incomeCount += 1;
    totalRevenue += magnitude;
    const source = tx.source || 'manual';
    revenueBySource[source] = (revenueBySource[source] ?? 0) + magnitude;
    if (isRestrictedFundType(tx.fundType)) {
      restrictedRevenue += magnitude;
    } else {
      unrestrictedRevenue += magnitude;
    }
  }

  for (const key of Object.keys(revenueBySource)) {
    revenueBySource[key] = roundCents(revenueBySource[key]);
  }

  return {
    revenueBySource,
    totalRevenue: roundCents(totalRevenue),
    totalExpense: roundCents(totalExpense),
    restrictedRevenue: roundCents(restrictedRevenue),
    unrestrictedRevenue: roundCents(unrestrictedRevenue),
    incomeCount,
    expenseCount,
    transferCount,
  };
}
