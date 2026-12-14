/** Shared vendor / invoice models for the Vendors workplace (Wave C). */

export interface VendorRecord {
  id: string;
  name: string;
  category?: string | null;
  invoice_count?: number | null;
  total_spent?: number | null;
  contact_name?: string | null;
  contact_email?: string | null;
  contact_phone?: string | null;
  payment_terms?: string | null;
  notes?: string | null;
  w9_status?: string | null;
  is_active?: boolean | null;
}

export interface InvoiceRecord {
  id: string;
  vendor_id?: string | null;
  status: string;
  due_date?: string | null;
  invoice_date?: string | null;
  currency?: string | null;
  paid_date?: string | null;
  amount?: number | null;
  description?: string | null;
  invoice_number?: string | null;
  approved_by?: string | null;
  approved_at?: string | null;
  vendors?: { name?: string | null; category?: string | null } | null;
}

/** Bank txn row fields needed for vendor match history. */
export interface MatchTxnRecord {
  id: string;
  matched_vendor_invoice_id?: string | null;
  match_kind?: string | null;
  matched_at?: string | null;
  transaction_date?: string | null;
  account_name?: string | null;
  description?: string | null;
  amount?: number | null;
  vendor_name?: string | null;
}

export interface MatchHistoryItem {
  transactionId: string;
  invoiceId: string;
  label: string;
  amount: number | null | undefined;
  matchedAt: string | null;
}
