import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useToast } from '@components/ui/Toast';

import { financialsApi } from '@api/domains/financials';
import { parseApprovalAmount, summarizeApprovalMoney } from '../../../../approvals/approvalMoney';

import type { AddInvoiceFormValues } from '../components/AddInvoiceModal';
import type { AddVendorFormValues } from '../components/AddVendorModal';
import type { InvoiceRecord, MatchTxnRecord, VendorRecord } from '../types';
import { buildVendorMatchHistory } from '../utils/buildMatchHistory';
import { formatMatchPaidLabel } from '../utils/formatMatchLabel';

export function useVendorsInvoicesSection({ nonprofitId }: { nonprofitId: string | undefined }) {
  const toast = useToast();
  const [vendors, setVendors] = useState<VendorRecord[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [transactions, setTransactions] = useState<MatchTxnRecord[]>([]);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [showAddInvoice, setShowAddInvoice] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionInvoiceId, setActionInvoiceId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [writeError, setWriteError] = useState<string | null>(null);
  const loaded = useRef(false);
  const generation = useRef(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');

  const fetchData = useCallback(async () => {
    const request = ++generation.current;
    if (!nonprofitId) {
      setLoadError('Select an organization to load invoices.');
      setLoading(false);
      return false;
    }
    setLoading(!loaded.current);
    setLoadError(null);
    try {
      const [vendorRes, invoiceRes, txnRes] = await Promise.all([
        financialsApi.listVendors(nonprofitId),
        financialsApi.listInvoices(nonprofitId),
        financialsApi.listTransactions(nonprofitId),
      ]);
      if (request !== generation.current) return false;
      const error = vendorRes.error || invoiceRes.error || txnRes.error;
      if (error) throw error;
      if (!vendorRes.data || !invoiceRes.data || !txnRes.data)
        throw new Error('Incomplete invoice workspace response.');
      setVendors(vendorRes.data as VendorRecord[]);
      setInvoices(invoiceRes.data as InvoiceRecord[]);
      setTransactions(txnRes.data as MatchTxnRecord[]);
      loaded.current = true;
      return true;
    } catch (error) {
      if (request === generation.current)
        setLoadError(
          error instanceof Error ? error.message : 'Unable to load vendors and invoices.',
        );
      return false;
    } finally {
      if (request === generation.current) setLoading(false);
    }
  }, [nonprofitId]);

  useEffect(() => {
    void fetchData();
    return () => {
      generation.current += 1;
    };
  }, [fetchData]);

  const selectedVendor = useMemo(
    () => vendors.find((v) => v.id === selectedVendorId) || null,
    [vendors, selectedVendorId],
  );

  const matchHistory = useMemo(
    () =>
      selectedVendor ? buildVendorMatchHistory(selectedVendor.id, invoices, transactions) : [],
    [selectedVendor, invoices, transactions],
  );

  const matchLabelByInvoiceId = useMemo(() => {
    const map = new Map<string, string>();
    for (const txn of transactions) {
      const invId = txn.matched_vendor_invoice_id;
      if (!invId) continue;
      if (txn.match_kind && txn.match_kind !== 'vendor_invoice') continue;
      if (map.has(invId)) continue;
      map.set(
        invId,
        formatMatchPaidLabel({
          accountName: txn.account_name,
          matchedAt: txn.matched_at,
          transactionDate: txn.transaction_date,
        }),
      );
    }
    return map;
  }, [transactions]);

  const handleAddVendor = async (form: AddVendorFormValues) => {
    if (!nonprofitId) return;
    setSaving(true);
    const { data, error } = await financialsApi.createVendor({
      nonprofit_id: nonprofitId,
      name: form.name.trim(),
      category: form.category,
      contact_name: form.contact_name || null,
      contact_email: form.contact_email || null,
      contact_phone: form.contact_phone || null,
      payment_terms: form.payment_terms,
      notes: form.notes || null,
      w9_status: 'not_collected',
    });
    setSaving(false);
    if (error || !data) {
      toast.error(error?.message || 'Vendor was not saved. No record returned.');
      return;
    }
    if (data) {
      setVendors((prev) => [data as VendorRecord, ...prev]);
      setSelectedVendorId((data as VendorRecord).id);
    }
    setShowAddVendor(false);
    toast.success('Vendor created');
  };

  const handleSaveVendor = async (updates: Partial<VendorRecord>) => {
    if (!selectedVendor) return;
    setSaving(true);
    const { data, error } = await financialsApi.updateVendor(selectedVendor.id, updates);
    setSaving(false);
    if (error || !data) {
      toast.error(error?.message || 'Vendor was not saved. No record returned.');
      return;
    }
    const next = data as VendorRecord;
    setVendors((prev) => prev.map((v) => (v.id === selectedVendor.id ? { ...v, ...next } : v)));
    toast.success('Vendor details saved');
  };

  const handleAddInvoice = async (form: AddInvoiceFormValues, existing?: InvoiceRecord | null) => {
    const vendor = existing ? vendors.find((row) => row.id === existing.vendor_id) : selectedVendor;
    const amount = parseApprovalAmount(form.amountDollars);
    if (
      !nonprofitId ||
      !vendor ||
      amount === null ||
      !form.invoice_date ||
      !/^[A-Z]{3}$/.test(form.currency)
    )
      return;
    setSaving(true);
    setWriteError(null);
    try {
      const details = {
        description: form.description.trim(),
        amount,
        invoice_date: form.invoice_date,
        currency: form.currency,
        due_date: form.due_date || null,
        invoice_number: form.invoice_number.trim() || null,
      };
      const { data, error } = existing
        ? await financialsApi.updateInvoice(existing.id, details)
        : await financialsApi.createInvoice({
            ...details,
            nonprofit_id: nonprofitId,
            vendor_id: vendor.id,
            status: 'draft',
          });
      if (error) throw error;
      if (!data)
        throw new Error('No saved invoice returned. Reload before creating another draft.');
      const row = {
        ...(data as InvoiceRecord),
        vendors: { name: vendor.name, category: vendor.category },
      };
      setInvoices((prev) =>
        existing
          ? prev.map((invoice) => (invoice.id === existing.id ? row : invoice))
          : [row, ...prev],
      );
      setShowAddInvoice(false);
      toast.success(
        existing ? 'Invoice details saved; fresh approval required' : 'Invoice draft created',
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Invoice was not saved. Reload and check before trying again.';
      setWriteError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleLifecycleAction = async (invoice: InvoiceRecord, nextStatus: string) => {
    if (nextStatus !== 'pending' || invoice.status !== 'draft') return;
    setActionInvoiceId(invoice.id);
    try {
      const { data, error } = await financialsApi.updateInvoice(invoice.id, { status: nextStatus });
      if (error) throw error;
      if (!data) throw new Error('Invoice status was not confirmed. Reload to check.');
      setInvoices((prev) =>
        prev.map((i) => (i.id === invoice.id ? { ...i, ...(data as InvoiceRecord) } : i)),
      );
      toast.success('Invoice submitted for approval');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Invoice status was not updated.');
    } finally {
      setActionInvoiceId(null);
    }
  };

  const filteredInvoices = useMemo(() => {
    return invoices.filter((inv) => {
      if (selectedVendorId && inv.vendor_id !== selectedVendorId) return false;
      if (filterStatus !== 'all' && inv.status !== filterStatus) return false;
      if (
        searchQuery &&
        !inv.vendors?.name?.toLowerCase().includes(searchQuery.toLowerCase()) &&
        !inv.description?.toLowerCase().includes(searchQuery.toLowerCase())
      ) {
        return false;
      }
      return true;
    });
  }, [invoices, filterStatus, searchQuery, selectedVendorId]);

  const totalPending = useMemo(
    () =>
      summarizeApprovalMoney(invoices.filter((i) => ['pending', 'approved'].includes(i.status))),
    [invoices],
  );

  const totalOverdue = useMemo(
    () =>
      summarizeApprovalMoney(
        invoices.filter(
          (i) => i.status !== 'paid' && i.due_date && new Date(i.due_date) < new Date(),
        ),
      ),
    [invoices],
  );

  const totalPaidThisMonth = useMemo(
    () =>
      summarizeApprovalMoney(
        invoices.filter((i) => {
          if (i.status !== 'paid' || !i.paid_date) return false;
          const d = new Date(i.paid_date as string);
          const now = new Date();
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }),
      ),
    [invoices],
  );

  return {
    vendors,
    invoices,
    selectedVendor,
    selectedVendorId,
    setSelectedVendorId,
    showAddVendor,
    setShowAddVendor,
    showAddInvoice,
    setShowAddInvoice,
    saving,
    actionInvoiceId,
    loading,
    loadError,
    hasLoaded: loaded.current,
    writeError,
    setWriteError,
    fetchData,
    searchQuery,
    setSearchQuery,
    filterStatus,
    setFilterStatus,
    filteredInvoices,
    matchHistory,
    matchLabelByInvoiceId,
    totalPending,
    totalOverdue,
    totalPaidThisMonth,
    pendingInvoiceCount: totalPending.count,
    handleAddVendor,
    handleSaveVendor,
    handleAddInvoice,
    handleLifecycleAction,
  };
}
