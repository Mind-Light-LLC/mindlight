/**
 * QuickBooks transaction documents as `financial_transactions` rows.
 *
 * Moved out of `QuickBooksAdapter.processSyncData` (with its `mapCategory`),
 * which keeps the upsert. Pure: no I/O and no adapter state, so the nonprofit,
 * connector, run and sync timestamp arrive as input.
 */
import {
  FINANCE_SOURCE_MAPPING_VERSION,
  sourceCurrencyFields,
  sourceMajorAmount,
} from '../../finance/sourceCurrency.ts';
import { expandExpenseLines, linesReconcile, type QboLine } from '../mappers/expenseLines.ts';
import type { AccountClassification, AccountClassificationMap } from './accountRows.ts';
import { applyFinancialTransactionOverlays } from './financialTransactionOverlays.ts';

export { applyFinancialTransactionOverlays };

/** The source-run mapping contract both sync modes record. */
export const BOOK_CURRENCY_MAPPING = {
  mappingVersion: FINANCE_SOURCE_MAPPING_VERSION,
  sourceFields: [
    'TxnDate',
    'TotalAmt',
    'CurrencyRef.value',
    'PrivateNote',
    'AccountRef',
    'CustomerRef',
  ],
  mappedFields: [
    'transaction_date',
    'amount',
    'currency',
    'description',
    'account_name',
    'customer_name',
    'raw_data',
    'reconciliation_meta',
  ],
};

interface QboRef {
  value?: string;
  name?: string;
}

/** A QuickBooks line, with the two details read here beyond `QboLine`. */
export interface QuickBooksLine extends QboLine {
  ItemBasedExpenseLineDetail?: { ItemRef?: QboRef };
  JournalEntryLineDetail?: { AccountRef?: QboRef; ClassRef?: QboRef; PostingType?: string };
}

/** The fields of a QuickBooks transaction document these rows read. */
export interface QuickBooksDocument {
  Id?: string;
  TxnDate?: string;
  TotalAmt?: number | string;
  DocNumber?: string;
  PrivateNote?: string;
  PaymentType?: string;
  CurrencyRef?: { value?: string };
  AccountRef?: QboRef;
  EntityRef?: QboRef;
  VendorRef?: QboRef;
  APAccountRef?: QboRef;
  CustomerRef?: QboRef;
  DepositToAccountRef?: QboRef;
  Line?: QuickBooksLine[];
}

/** The five document lists one sync maps, as QuickBooks returns them. */
export interface QuickBooksDocumentLists {
  purchases: QuickBooksDocument[];
  bills: QuickBooksDocument[];
  invoices: QuickBooksDocument[];
  deposits: QuickBooksDocument[];
  journals: QuickBooksDocument[];
}

/**
 * Every row one sync writes: purchases, bills, invoices, deposits, then journal
 * entries. A source amount that cannot be stored exactly throws here, before
 * the adapter writes any of them.
 */
export function transactionRows(input: {
  nonprofitId: string;
  connectorId: string;
  runId: string;
  /** The sync's own timestamp, stamped on every row as `source_updated_at`. */
  now: string;
  data: QuickBooksDocumentLists;
  accountMap: AccountClassificationMap;
  /** Optional existing `financial_transactions` rows so overlays and human coding survive re-sync. */
  existingRows?: readonly Record<string, unknown>[];
}): Record<string, unknown>[] {
  const { nonprofitId, connectorId, runId, now, data, accountMap, existingRows } = input;
  const transactions: Record<string, unknown>[] = [];

  // Resolve an expense line's source account against the synced Chart of Accounts
  // so the row carries a real function_type / fund_type instead of the heuristic.
  const classifyLines = (
    lines: readonly QuickBooksLine[] | null | undefined,
  ): AccountClassification | undefined => {
    if (!lines) return undefined;
    for (const line of lines) {
      const accountId =
        line?.AccountBasedExpenseLineDetail?.AccountRef?.value ||
        line?.JournalEntryLineDetail?.AccountRef?.value;
      if (accountId && accountMap.has(accountId)) return accountMap.get(accountId);
    }
    return undefined;
  };

  /**
   * One row PER LINE when the lines reconcile to the document total.
   *
   * Falls back to a single row at TotalAmt when the document has no usable
   * lines, or when the lines do not add up (tax, discounts, adjustments we do
   * not model). Splitting a document that does not reconcile would make the
   * ledger silently disagree with the books by the difference; dropping it
   * would be worse still.
   */
  const expand = (doc: QuickBooksDocument, base: Record<string, unknown>, total: unknown) => {
    const sourceTotal = sourceMajorAmount(total);
    for (const line of doc?.Line ?? []) {
      if (
        line.Amount != null ||
        line.AccountBasedExpenseLineDetail ||
        line.ItemBasedExpenseLineDetail
      ) {
        sourceMajorAmount(line.Amount);
      }
    }
    const canonicalBase = {
      ...base,
      ...sourceCurrencyFields(doc.CurrencyRef?.value, 'CurrencyRef.value'),
      raw_data: {
        source_amount: total,
        source_currency: doc.CurrencyRef?.value ?? null,
        ...(doc.Line ? { source_lines: doc.Line } : {}),
      },
    };
    const lines = expandExpenseLines(doc?.Line, accountMap);
    if (lines.length === 0 || !linesReconcile(lines, sourceTotal)) {
      const cls = classifyLines(doc?.Line);
      transactions.push({
        ...canonicalBase,
        amount: -Math.abs(sourceTotal),
        function_type: cls?.functionType ?? null,
        fund_type: cls?.fundType || 'unrestricted',
      });
      return;
    }
    for (const line of lines) {
      transactions.push({
        ...canonicalBase,
        external_id: `${base.external_id}_${line.lineSuffix}`,
        amount: -Math.abs(sourceMajorAmount(line.amount)),
        description: line.description ?? base.description,
        // ClassRef is the program / fund dimension a nonprofit actually keeps
        // its books in. Carried as the program label for attribution.
        program_area: line.className,
        function_type: line.functionType,
        fund_type: line.fundType || 'unrestricted',
      });
    }
  };

  // Purchases
  data.purchases.forEach((p) => {
    expand(
      p,
      {
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        source: 'quickbooks',
        external_id: `qb_purchase_${p.Id}`,
        external_type: p.PaymentType || 'Purchase',
        transaction_type: 'expense',
        transaction_date: p.TxnDate,
        description:
          p.PrivateNote || p.Line?.[0]?.Description || `Purchase #${p.DocNumber || p.Id}`,
        category: mapCategory(p.Line),
        account_name: p.AccountRef?.name || 'QuickBooks',
        vendor_name: p.EntityRef?.name || null,
        source_updated_at: now,
        last_sync_run_id: runId,
        status: 'synced',
      },
      p.TotalAmt,
    );
  });

  // Bills
  data.bills.forEach((b) => {
    expand(
      b,
      {
        nonprofit_id: nonprofitId,
        connector_id: connectorId,
        source: 'quickbooks',
        external_id: `qb_bill_${b.Id}`,
        external_type: 'Bill',
        transaction_type: 'expense',
        transaction_date: b.TxnDate,
        description: b.PrivateNote || `Bill from ${b.VendorRef?.name || 'vendor'}`,
        category: mapCategory(b.Line),
        account_name: b.APAccountRef?.name || 'Accounts Payable',
        vendor_name: b.VendorRef?.name || null,
        source_updated_at: now,
        last_sync_run_id: runId,
        status: 'synced',
      },
      b.TotalAmt,
    );
  });

  // Invoices
  data.invoices.forEach((inv) => {
    transactions.push({
      nonprofit_id: nonprofitId,
      connector_id: connectorId,
      source: 'quickbooks',
      external_id: `qb_invoice_${inv.Id}`,
      external_type: 'Invoice',
      transaction_type: 'income',
      transaction_date: inv.TxnDate,
      amount: Math.abs(sourceMajorAmount(inv.TotalAmt)),
      ...sourceCurrencyFields(inv.CurrencyRef?.value, 'CurrencyRef.value'),
      raw_data: { source_amount: inv.TotalAmt, source_currency: inv.CurrencyRef?.value ?? null },
      description: inv.PrivateNote || `Invoice #${inv.DocNumber || inv.Id}`,
      category: 'Revenue',
      account_name: 'Accounts Receivable',
      customer_name: inv.CustomerRef?.name || null,
      fund_type: 'unrestricted',
      source_updated_at: now,
      last_sync_run_id: runId,
      status: 'synced',
    });
  });

  // Deposits
  data.deposits.forEach((d) => {
    transactions.push({
      nonprofit_id: nonprofitId,
      connector_id: connectorId,
      source: 'quickbooks',
      external_id: `qb_deposit_${d.Id}`,
      external_type: 'Deposit',
      transaction_type: 'income',
      transaction_date: d.TxnDate,
      amount: Math.abs(sourceMajorAmount(d.TotalAmt)),
      ...sourceCurrencyFields(d.CurrencyRef?.value, 'CurrencyRef.value'),
      raw_data: { source_amount: d.TotalAmt, source_currency: d.CurrencyRef?.value ?? null },
      description: d.PrivateNote || `Deposit to ${d.DepositToAccountRef?.name || 'bank'}`,
      category: 'Revenue',
      account_name: d.DepositToAccountRef?.name || 'Bank Account',
      fund_type: 'unrestricted',
      source_updated_at: now,
      last_sync_run_id: runId,
      status: 'synced',
    });
  });

  // A journal net is neither a cash movement nor a statement expense total.
  // Retain its source lines for reconciliation against an authoritative basis.
  data.journals.forEach((j) => {
    const lines: QuickBooksLine[] = Array.isArray(j.Line) ? j.Line : [];
    let netDebitHundredths = 0;
    for (const line of lines) {
      const detail = line?.JournalEntryLineDetail;
      if (!detail) continue;
      const amt = Math.round(sourceMajorAmount(line.Amount) * 100);
      if (detail.PostingType === 'Debit') netDebitHundredths += amt;
      else if (detail.PostingType === 'Credit') netDebitHundredths -= amt;
      if (!Number.isSafeInteger(netDebitHundredths))
        throw new Error('Source major-unit amount exceeds safe precision');
    }
    const netDebit = sourceMajorAmount(netDebitHundredths / 100);
    const cls = classifyLines(lines);
    const isExpense = netDebit >= 0;
    transactions.push({
      nonprofit_id: nonprofitId,
      connector_id: connectorId,
      source: 'quickbooks',
      external_id: `qb_journal_${j.Id}`,
      external_type: 'JournalEntry',
      transaction_type: isExpense ? 'expense' : 'income',
      transaction_date: j.TxnDate,
      amount: netDebit === 0 ? 0 : -netDebit,
      ...sourceCurrencyFields(j.CurrencyRef?.value, 'CurrencyRef.value'),
      raw_data: { source_lines: lines, source_currency: j.CurrencyRef?.value ?? null },
      description:
        j.PrivateNote || lines[0]?.Description || `Journal Entry #${j.DocNumber || j.Id}`,
      category: mapCategory(lines),
      account_name: cls?.accountName || 'Journal',
      function_type: isExpense ? (cls?.functionType ?? null) : null,
      fund_type: cls?.fundType || 'unrestricted',
      source_updated_at: now,
      last_sync_run_id: runId,
      status: 'synced',
    });
  });

  return existingRows && existingRows.length > 0
    ? applyFinancialTransactionOverlays(transactions, existingRows)
    : transactions;
}

function mapCategory(lines: readonly QuickBooksLine[] | null | undefined): string {
  if (!lines || lines.length === 0) return 'General Expenses';
  const firstLine = lines[0];
  const acctName = (
    firstLine?.AccountBasedExpenseLineDetail?.AccountRef?.name ||
    firstLine?.ItemBasedExpenseLineDetail?.ItemRef?.name ||
    firstLine?.Description ||
    ''
  ).toLowerCase();

  if (acctName.includes('payroll') || acctName.includes('salary') || acctName.includes('wage'))
    return 'Salaries';
  if (acctName.includes('rent') || acctName.includes('utilit')) return 'Occupancy';
  if (acctName.includes('travel') || acctName.includes('mileage')) return 'Travel';
  if (acctName.includes('food') || acctName.includes('meal')) return 'Meals & Entertainment';
  if (acctName.includes('office') || acctName.includes('supplies')) return 'Office Supplies';
  if (acctName.includes('insurance')) return 'Insurance & Benefits';
  if (acctName.includes('legal') || acctName.includes('accounting')) return 'Professional Fees';
  if (acctName.includes('software') || acctName.includes('tech')) return 'Technology';
  if (acctName.includes('marketing') || acctName.includes('advertis')) return 'Fundraising';
  if (acctName.includes('bank') || acctName.includes('fee')) return 'Bank Fees';

  return 'General Expenses';
}
