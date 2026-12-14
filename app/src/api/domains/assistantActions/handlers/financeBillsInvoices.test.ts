import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeBillsHandlers } from './financeBills';
import { financeBillsStore } from './financeBillsStore';
import { STALE_REFUSAL } from './financeBillsGuard';
import type { FinanceApprovalState } from '../../approvals';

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
const INVOICE_ID = '66666666-7777-8888-9999-000000000000';
const REQUEST_ID = '22222222-3333-4444-5555-666666666666';
const VENDOR_ID = '11111111-2222-3333-4444-555555555555';
const RUN = { executeImmediately: true };
const from = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });

const bill = (overrides: Record<string, unknown> = {}) => ({
  id: INVOICE_ID,
  vendor_id: VENDOR_ID,
  description: 'Flyers',
  amount: 120000,
  invoice_number: 'A-17',
  invoice_date: '2026-11-20',
  due_date: '2026-12-15',
  status: 'pending',
  paid_date: null,
  approval_revision: 3,
  ...overrides,
});

const decided = (overrides: Partial<FinanceApprovalState> = {}) =>
  ({
    approved: true,
    rejected: false,
    approval_count: 1,
    required_approvals: 1,
    ...overrides,
  }) as FinanceApprovalState;

beforeEach(() => {
  vi.clearAllMocks();
  store.readInvoice.mockResolvedValue({ row: bill(), error: null });
  store.updateInvoice.mockResolvedValue({ row: { id: INVOICE_ID }, error: null });
  store.recordDecision.mockResolvedValue({ state: decided(), error: null });
  store.currentUserId.mockResolvedValue('user-1');
});

describe('vendor_invoice_approve', () => {
  const args = { ...RUN, invoice_id: INVOICE_ID, status: 'approved' };

  it('records the decision through the approval door, pinned to the revision read', async () => {
    const out = await financeBillsHandlers.vendor_invoice_approve(
      { ...args, ...from({ status: 'pending', approval_revision: 3 }) },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(out.message).toMatch(/No money moved/);
    expect(store.readInvoice).toHaveBeenCalledWith(INVOICE_ID, ORG);
    expect(store.recordDecision).toHaveBeenCalledWith({
      nonprofitId: ORG,
      entityType: 'invoice',
      entityId: INVOICE_ID,
      expectedRevision: 3,
      decision: 'approve',
      note: null,
    });
    expect(store.updateInvoice).not.toHaveBeenCalled();
  });

  it('refuses when the bill was edited after Phil staged it', async () => {
    store.readInvoice.mockResolvedValue({ row: bill({ approval_revision: 4 }), error: null });
    const out = await financeBillsHandlers.vendor_invoice_approve(
      { ...args, ...from({ status: 'pending', approval_revision: 3 }) },
      ORG,
    );
    expect(out.message).toBe(STALE_REFUSAL);
    expect(store.recordDecision).not.toHaveBeenCalled();
  });

  it('refuses when the approval state moved between the read and the decision', async () => {
    store.recordDecision.mockResolvedValue({ state: null, error: 'stale' });
    const out = await financeBillsHandlers.vendor_invoice_approve(args, ORG);
    expect(out.message).toBe(STALE_REFUSAL);
  });

  it('refuses a bill that is not waiting for approval', async () => {
    store.readInvoice.mockResolvedValue({ row: bill({ status: 'draft' }), error: null });
    const out = await financeBillsHandlers.vendor_invoice_approve(args, ORG);
    expect(out.success).toBe(false);
    expect(store.recordDecision).not.toHaveBeenCalled();
  });

  it('says so when more approvals are still needed', async () => {
    store.recordDecision.mockResolvedValue({
      state: decided({ approved: false, approval_count: 1, required_approvals: 2 }),
      error: null,
    });
    const out = await financeBillsHandlers.vendor_invoice_approve(args, ORG);
    expect(out.message).toMatch(/1 of 2/);
  });
});

describe('vendor_invoice_mark_paid', () => {
  const args = { ...RUN, invoice_id: INVOICE_ID, status: 'paid', paid_date: '2026-11-24' };

  it('sets status and paid date only, on an approved bill in this org', async () => {
    store.readInvoice.mockResolvedValue({ row: bill({ status: 'approved' }), error: null });
    const out = await financeBillsHandlers.vendor_invoice_mark_paid(
      { ...args, ...from({ status: 'approved', paid_date: null, approval_revision: 3 }) },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.updateInvoice).toHaveBeenCalledWith(INVOICE_ID, ORG, {
      status: 'paid',
      paid_date: '2026-11-24',
    });
  });

  it('refuses a bill that is not approved', async () => {
    const out = await financeBillsHandlers.vendor_invoice_mark_paid(args, ORG);
    expect(out.message).toMatch(/Only an approved bill/);
    expect(store.updateInvoice).not.toHaveBeenCalled();
  });

  it('refuses a stale status', async () => {
    store.readInvoice.mockResolvedValue({ row: bill({ status: 'paid' }), error: null });
    const out = await financeBillsHandlers.vendor_invoice_mark_paid(
      { ...args, ...from({ status: 'approved', paid_date: null, approval_revision: 3 }) },
      ORG,
    );
    expect(out.message).toBe(STALE_REFUSAL);
    expect(store.updateInvoice).not.toHaveBeenCalled();
  });
});

describe('vendor_invoice_update and create', () => {
  it('edits amount in cents and the due date, refusing a stale amount', async () => {
    const edit = { ...RUN, invoice_id: INVOICE_ID, amount_cents: 115000, due_date: '2027-01-05' };
    const ok = await financeBillsHandlers.vendor_invoice_update(
      { ...edit, ...from({ amount_cents: 120000, due_date: '2026-12-15', approval_revision: 3 }) },
      ORG,
    );
    expect(ok.success).toBe(true);
    expect(store.updateInvoice).toHaveBeenCalledWith(INVOICE_ID, ORG, {
      amount: 115000,
      due_date: '2027-01-05',
    });
    store.updateInvoice.mockClear();
    const stale = await financeBillsHandlers.vendor_invoice_update(
      { ...edit, ...from({ amount_cents: 99000, approval_revision: 3 }) },
      ORG,
    );
    expect(stale.message).toBe(STALE_REFUSAL);
    expect(store.updateInvoice).not.toHaveBeenCalled();
  });

  it('enters a draft bill only on a vendor in this org', async () => {
    store.readVendor.mockResolvedValue({ row: null, error: null });
    const args = { ...RUN, vendor_id: VENDOR_ID, description: 'Flyers', amount_cents: 120000 };
    const refused = await financeBillsHandlers.vendor_invoice_create(args, ORG);
    expect(refused.success).toBe(false);
    expect(store.insertInvoice).not.toHaveBeenCalled();

    store.readVendor.mockResolvedValue({ row: { id: VENDOR_ID, name: 'Acme' }, error: null });
    store.insertInvoice.mockResolvedValue({ row: { id: 'new-bill' }, error: null });
    const ok = await financeBillsHandlers.vendor_invoice_create(args, ORG);
    expect(ok.success).toBe(true);
    expect(store.insertInvoice.mock.calls[0][0]).toMatchObject({
      nonprofit_id: ORG,
      vendor_id: VENDOR_ID,
      amount: 120000,
      status: 'draft',
      currency: 'USD',
      created_by: 'user-1',
    });
  });
});
