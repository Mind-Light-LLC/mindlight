import { formatMatchPaidLabel } from './formatMatchLabel';
import type { InvoiceRecord, MatchHistoryItem, MatchTxnRecord } from '../types';

/** Match history for one vendor from Wave B Inbox matches. */
export function buildVendorMatchHistory(
  vendorId: string,
  invoices: InvoiceRecord[],
  transactions: MatchTxnRecord[],
): MatchHistoryItem[] {
  const invoiceIds = new Set(invoices.filter((i) => i.vendor_id === vendorId).map((i) => i.id));
  if (invoiceIds.size === 0) return [];

  const items: MatchHistoryItem[] = [];
  for (const txn of transactions) {
    const invId = txn.matched_vendor_invoice_id;
    if (!invId || !invoiceIds.has(invId)) continue;
    if (txn.match_kind && txn.match_kind !== 'vendor_invoice') continue;
    items.push({
      transactionId: txn.id,
      invoiceId: invId,
      label: formatMatchPaidLabel({
        accountName: txn.account_name,
        matchedAt: txn.matched_at,
        transactionDate: txn.transaction_date,
      }),
      amount: txn.amount,
      matchedAt: txn.matched_at || txn.transaction_date || null,
    });
  }
  items.sort((a, b) => {
    const ta = a.matchedAt ? Date.parse(a.matchedAt) : 0;
    const tb = b.matchedAt ? Date.parse(b.matchedAt) : 0;
    return tb - ta;
  });
  return items;
}
