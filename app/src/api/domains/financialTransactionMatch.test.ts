import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiMocks = vi.hoisted(() => ({
  update: vi.fn(),
  query: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    update: (...args: unknown[]) => apiMocks.update(...args),
    query: (...args: unknown[]) => apiMocks.query(...args),
  },
}));

import { financialTransactionMatchApi } from './financialTransactionMatch';

const FIXED_ISO = '2026-11-30T19:00:00.000Z';

describe('financialTransactionMatchApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(FIXED_ISO));
    apiMocks.update.mockResolvedValue({ data: { id: 'txn-1' }, error: null });
    apiMocks.query.mockResolvedValue({ data: [], error: null });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('matches a stripe_payout and stamps matched_payout_id, matched_at, and reconciled_at', async () => {
    const res = await financialTransactionMatchApi.matchTransaction('txn-payout-1', {
      kind: 'stripe_payout',
      payout_id: 'po_settled_1',
    });

    expect(res.error).toBeNull();
    expect(apiMocks.update).toHaveBeenCalledTimes(1);
    expect(apiMocks.update).toHaveBeenCalledWith('financial_transactions', 'txn-payout-1', {
      match_kind: 'stripe_payout',
      matched_vendor_invoice_id: null,
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: null,
      matched_payout_id: 'po_settled_1',
      matched_donation_id: null,
      matched_at: FIXED_ISO,
      reconciled_at: FIXED_ISO,
      updated_at: FIXED_ISO,
    });
  });

  it('matches a donation and stamps matched_donation_id, matched_at, and reconciled_at', async () => {
    const res = await financialTransactionMatchApi.matchTransaction('txn-donation-1', {
      kind: 'donation',
      donation_id: 'don-123',
    });

    expect(res.error).toBeNull();
    expect(apiMocks.update).toHaveBeenCalledTimes(1);
    expect(apiMocks.update).toHaveBeenCalledWith('financial_transactions', 'txn-donation-1', {
      match_kind: 'donation',
      matched_vendor_invoice_id: null,
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: null,
      matched_payout_id: null,
      matched_donation_id: 'don-123',
      matched_at: FIXED_ISO,
      reconciled_at: FIXED_ISO,
      updated_at: FIXED_ISO,
    });
  });

  it('preserves vendor_invoice, recurring_expense, payroll_period, and expense_request matches with null payout/donation columns', async () => {
    await financialTransactionMatchApi.matchTransaction('txn-inv', {
      kind: 'vendor_invoice',
      vendor_invoice_id: 'inv-9',
    });
    expect(apiMocks.update).toHaveBeenNthCalledWith(1, 'financial_transactions', 'txn-inv', {
      match_kind: 'vendor_invoice',
      matched_vendor_invoice_id: 'inv-9',
      matched_recurring_expense_id: null,
      matched_payroll_period_start: null,
      matched_payroll_period_end: null,
      matched_expense_request_id: null,
      matched_payout_id: null,
      matched_donation_id: null,
      matched_at: FIXED_ISO,
      reconciled_at: FIXED_ISO,
      updated_at: FIXED_ISO,
    });
    expect(apiMocks.update).toHaveBeenNthCalledWith(2, 'vendor_invoices', 'inv-9', {
      status: 'paid',
      paid_date: '2026-11-30',
      updated_at: FIXED_ISO,
    });

    apiMocks.update.mockClear();
    await financialTransactionMatchApi.matchTransaction('txn-rec', {
      kind: 'recurring_expense',
      recurring_expense_id: 'rec-2',
    });
    expect(apiMocks.update).toHaveBeenCalledWith(
      'financial_transactions',
      'txn-rec',
      expect.objectContaining({
        match_kind: 'recurring_expense',
        matched_recurring_expense_id: 'rec-2',
        matched_payout_id: null,
        matched_donation_id: null,
        reconciled_at: FIXED_ISO,
      }),
    );

    apiMocks.update.mockClear();
    await financialTransactionMatchApi.matchTransaction('txn-pay', {
      kind: 'payroll_period',
      period_start: '2026-11-01',
      period_end: '2026-11-15',
    });
    expect(apiMocks.update).toHaveBeenCalledWith(
      'financial_transactions',
      'txn-pay',
      expect.objectContaining({
        match_kind: 'payroll_period',
        matched_payroll_period_start: '2026-11-01',
        matched_payroll_period_end: '2026-11-15',
        matched_payout_id: null,
        matched_donation_id: null,
        reconciled_at: FIXED_ISO,
      }),
    );

    apiMocks.update.mockClear();
    await financialTransactionMatchApi.matchTransaction('txn-req', {
      kind: 'expense_request',
      expense_request_id: 'req-4',
    });
    expect(apiMocks.update).toHaveBeenNthCalledWith(
      1,
      'financial_transactions',
      'txn-req',
      expect.objectContaining({
        match_kind: 'expense_request',
        matched_expense_request_id: 'req-4',
        matched_payout_id: null,
        matched_donation_id: null,
        reconciled_at: FIXED_ISO,
      }),
    );
    expect(apiMocks.update).toHaveBeenNthCalledWith(2, 'expense_requests', 'req-4', {
      status: 'reimbursed',
      reimbursed_at: FIXED_ISO,
      updated_at: FIXED_ISO,
    });
  });

  it('short-circuits downstream updates when financial_transactions update fails', async () => {
    const dbErr = new Error('constraint failed');
    apiMocks.update.mockResolvedValueOnce({ data: null, error: dbErr });

    const res = await financialTransactionMatchApi.matchTransaction('txn-inv', {
      kind: 'vendor_invoice',
      vendor_invoice_id: 'inv-9',
    });
    expect(res.error).toBe(dbErr);
    expect(apiMocks.update).toHaveBeenCalledTimes(1);
  });

  it('clears matched_payout_id, matched_donation_id, matched_at, and reconciled_at on unmatchTransaction', async () => {
    await financialTransactionMatchApi.unmatchTransaction('txn-payout-1');

    expect(apiMocks.update).toHaveBeenCalledWith('financial_transactions', 'txn-payout-1', {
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
      updated_at: FIXED_ISO,
    });
  });

  it('queries non-deleted payroll_allocations ordered by period_start desc', async () => {
    const chain = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      is: vi.fn().mockReturnThis(),
      order: vi.fn().mockReturnThis(),
    };
    apiMocks.query.mockImplementation(
      (_table: string, builder: (q: typeof chain) => typeof chain) => {
        builder(chain);
        return Promise.resolve({ data: [{ id: 'pa-1' }], error: null });
      },
    );

    const res = await financialTransactionMatchApi.listPayrollAllocations('org-1');
    expect(res).toEqual({ data: [{ id: 'pa-1' }], error: null });
    expect(chain.select).toHaveBeenCalledWith('*');
    expect(chain.eq).toHaveBeenCalledWith('nonprofit_id', 'org-1');
    expect(chain.is).toHaveBeenCalledWith('deleted_at', null);
    expect(chain.order).toHaveBeenCalledWith('period_start', { ascending: false });
  });
});
