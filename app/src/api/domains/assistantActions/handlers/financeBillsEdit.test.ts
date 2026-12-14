import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeBillsEditHandlers } from './financeBillsEdit';
import { financeBillsStore } from './financeBillsStore';
import { STALE_REFUSAL } from './financeBillsGuard';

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

describe('vendor_update', () => {
  it('writes only the changed fields, inside the caller org, when the from matches', async () => {
    const out = await financeBillsEditHandlers.vendor_update(
      {
        ...APPROVED_RUN,
        ...from({ w9_status: 'requested', contact_email: 'old@acme.test' }),
        vendor_id: VENDOR_ID,
        w9_status: 'on_file',
        contact_email: 'billing@acme.test',
      },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.readVendor).toHaveBeenCalledWith(VENDOR_ID, ORG);
    expect(store.updateVendor).toHaveBeenCalledWith(VENDOR_ID, ORG, {
      w9_status: 'on_file',
      contact_email: 'billing@acme.test',
    });
  });

  it('refuses a stale from and writes nothing', async () => {
    store.readVendor.mockResolvedValue({
      row: { ...vendorRow, w9_status: 'on_file' },
      error: null,
    });
    const out = await financeBillsEditHandlers.vendor_update(
      {
        ...APPROVED_RUN,
        ...from({ w9_status: 'requested' }),
        vendor_id: VENDOR_ID,
        w9_status: 'expired',
      },
      ORG,
    );
    expect(out).toEqual({ success: false, data: null, message: STALE_REFUSAL });
    expect(store.updateVendor).not.toHaveBeenCalled();
  });

  it('refuses a from key it cannot compare (fail closed)', async () => {
    const out = await financeBillsEditHandlers.vendor_update(
      { ...APPROVED_RUN, ...from({ mystery: 'x' }), vendor_id: VENDOR_ID, w9_status: 'on_file' },
      ORG,
    );
    expect(out.message).toBe(STALE_REFUSAL);
    expect(store.updateVendor).not.toHaveBeenCalled();
  });

  it('a vendor outside this org is refused, never written', async () => {
    store.readVendor.mockResolvedValue({ row: null, error: null });
    const out = await financeBillsEditHandlers.vendor_update(
      { ...APPROVED_RUN, vendor_id: VENDOR_ID, w9_status: 'on_file' },
      ORG,
    );
    expect(out.success).toBe(false);
    expect(out.message).toMatch(/not in this workspace/);
    expect(store.updateVendor).not.toHaveBeenCalled();
  });

  it('rejects a value outside the options a person picks from', async () => {
    const out = await financeBillsEditHandlers.vendor_update(
      { ...APPROVED_RUN, vendor_id: VENDOR_ID, payment_terms: 'net_900' },
      ORG,
    );
    expect(out.success).toBe(false);
    expect(store.readVendor).not.toHaveBeenCalled();
  });

  it('an update RLS filtered out is reported as not saved', async () => {
    store.updateVendor.mockResolvedValue({ row: null, error: null });
    const out = await financeBillsEditHandlers.vendor_update(
      { ...APPROVED_RUN, vendor_id: VENDOR_ID, notes: 'Prefers ACH' },
      ORG,
    );
    expect(out.success).toBe(false);
    expect(out.message).toMatch(/not saved/);
  });
});

describe('vendor_create', () => {
  it('adds the vendor to the caller org with the live column names', async () => {
    const out = await financeBillsEditHandlers.vendor_create(
      { ...APPROVED_RUN, name: 'Bay Area Catering', payment_terms: 'net_15' },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.insertVendor).toHaveBeenCalledWith({
      nonprofit_id: ORG,
      name: 'Bay Area Catering',
      category: 'other',
      contact_name: null,
      contact_email: null,
      contact_phone: null,
      payment_terms: 'net_15',
      w9_status: 'not_collected',
      notes: null,
    });
  });

  it('needs a name', async () => {
    const out = await financeBillsEditHandlers.vendor_create({ ...APPROVED_RUN }, ORG);
    expect(out.success).toBe(false);
    expect(store.insertVendor).not.toHaveBeenCalled();
  });
});
