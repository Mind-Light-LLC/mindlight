import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FINANCE_BILLS_ACTIONS, financeBillsHandlers } from './financeBills';
import { financeBillsEditHandlers } from './financeBillsEdit';
import { financeBillsStore } from './financeBillsStore';
import { NEEDS_APPROVAL, STALE_REFUSAL } from './financeBillsGuard';

vi.mock('./financeBillsStore', () => ({
  financeBillsStore: {
    readVendor: vi.fn(),
    readInvoice: vi.fn(),
    readExpenseRequest: vi.fn(),
    updateVendor: vi.fn(),
    updateInvoice: vi.fn(),
    insertVendor: vi.fn(),
    insertInvoice: vi.fn(),
    insertExpenseRequest: vi.fn(),
    currentUserId: vi.fn(),
    recordDecision: vi.fn(),
  },
}));

const store = vi.mocked(financeBillsStore);
const ORG = 'np-1';
const VENDOR_ID = '11111111-2222-3333-4444-555555555555';
const APPROVED_RUN = { executeImmediately: true };

const vendorRow = {
  id: VENDOR_ID,
  name: 'Acme Printing',
  category: 'other',
  contact_name: 'Ana',
  contact_email: 'old@acme.test',
  contact_phone: null,
  payment_terms: 'net_30',
  w9_status: 'requested',
  notes: null,
};

const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

beforeEach(() => {
  vi.clearAllMocks();
  store.readVendor.mockResolvedValue({ row: { ...vendorRow }, error: null });
  store.updateVendor.mockResolvedValue({ row: { id: VENDOR_ID }, error: null });
  store.insertVendor.mockResolvedValue({ row: { id: 'new-vendor' }, error: null });
  store.currentUserId.mockResolvedValue('user-1');
});

describe('finance bills handlers: the eager wrapper', () => {
  it('names exactly the tools the lazily loaded module handles', () => {
    expect(Object.keys(financeBillsHandlers).sort()).toEqual([...FINANCE_BILLS_ACTIONS].sort());
    expect(Object.keys(financeBillsEditHandlers).sort()).toEqual([...FINANCE_BILLS_ACTIONS].sort());
  });
});

describe('finance bills handlers: nothing runs before approval', () => {
  it('every handler refuses without the post-approval flag and touches no data', async () => {
    const names = Object.keys(financeBillsHandlers);
    expect(names.sort()).toEqual(
      [
        'expense_request_approve',
        'expense_request_create',
        'expense_request_reject',
        'vendor_create',
        'vendor_invoice_approve',
        'vendor_invoice_create',
        'vendor_invoice_mark_paid',
        'vendor_invoice_update',
        'vendor_update',
      ].sort(),
    );
    for (const name of names) {
      const out = await financeBillsHandlers[name](
        { vendor_id: VENDOR_ID, name: 'Acme', w9_status: 'on_file', status: 'approved' },
        ORG,
      );
      expect(out, name).toEqual({ success: false, data: null, message: NEEDS_APPROVAL });
    }
    for (const fn of Object.values(store)) expect(fn).not.toHaveBeenCalled();
  });

  it('an untrusted executeImmediately that is not exactly true still refuses', async () => {
    const out = await financeBillsHandlers.vendor_update(
      { executeImmediately: 'true', vendor_id: VENDOR_ID, w9_status: 'on_file' },
      ORG,
    );
    expect(out.message).toBe(NEEDS_APPROVAL);
    expect(store.updateVendor).not.toHaveBeenCalled();
  });
});
