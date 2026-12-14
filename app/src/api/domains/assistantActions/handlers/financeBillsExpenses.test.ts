import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeBillsHandlers } from './financeBills';
import { financeBillsStore } from './financeBillsStore';
import { STALE_REFUSAL, dollars } from './financeBillsGuard';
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
    readWorkspaceFile: vi.fn(),
    currentUserId: vi.fn(),
    recordDecision: vi.fn(),
  },
}));

const store = vi.mocked(financeBillsStore);
const ORG = 'np-1';
const INVOICE_ID = '66666666-7777-8888-9999-000000000000';
const REQUEST_ID = '22222222-3333-4444-5555-666666666666';
const VENDOR_ID = '11111111-2222-3333-4444-555555555555';
const FILE_ID = '33333333-4444-5555-6666-777777777777';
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

describe('expense requests', () => {
  beforeEach(() => {
    store.readExpenseRequest.mockResolvedValue({
      row: {
        id: REQUEST_ID,
        description: 'Supplies',
        amount: 4500,
        status: 'submitted',
        approval_revision: 1,
      },
      error: null,
    });
  });

  it('reject needs a reason and goes through the approval door with it', async () => {
    const args = { ...RUN, request_id: REQUEST_ID, status: 'rejected' };
    const noReason = await financeBillsHandlers.expense_request_reject(args, ORG);
    expect(noReason.success).toBe(false);
    expect(store.recordDecision).not.toHaveBeenCalled();

    store.recordDecision.mockResolvedValue({
      state: decided({ approved: false, rejected: true }),
      error: null,
    });
    const out = await financeBillsHandlers.expense_request_reject(
      { ...args, review_notes: 'Over budget' },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        entityType: 'expense_request',
        decision: 'reject',
        note: 'Over budget',
      }),
    );
  });

  it('approve refuses a request already decided since staging', async () => {
    store.readExpenseRequest.mockResolvedValue({
      row: { id: REQUEST_ID, status: 'approved', approval_revision: 2 },
      error: null,
    });
    const out = await financeBillsHandlers.expense_request_approve(
      {
        ...RUN,
        request_id: REQUEST_ID,
        status: 'approved',
        ...from({ status: 'submitted', approval_revision: 1 }),
      },
      ORG,
    );
    expect(out.message).toBe(STALE_REFUSAL);
    expect(store.recordDecision).not.toHaveBeenCalled();
  });

  it('create submits as the signed-in person, in cents', async () => {
    store.insertExpenseRequest.mockResolvedValue({ row: { id: 'req' }, error: null });
    const out = await financeBillsHandlers.expense_request_create(
      { ...RUN, description: 'Workshop supplies', amount_cents: 4500 },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.insertExpenseRequest.mock.calls[0][0]).toMatchObject({
      nonprofit_id: ORG,
      submitted_by: 'user-1',
      amount: 4500,
      status: 'submitted',
    });
  });

  it('a Phil-staged $123.45 expense approves to 12345 cents and reads back as $123.45', async () => {
    store.insertExpenseRequest.mockResolvedValue({ row: { id: 'req' }, error: null });
    store.readWorkspaceFile.mockResolvedValue({
      row: { id: FILE_ID, public_url: 'https://files.example/receipt.pdf' },
      error: null,
    });
    const staged = {
      description: 'Workshop supplies',
      amount_cents: 12345,
      vendor: 'Staples',
      category: 'supplies',
      expense_date: '2026-11-28',
      source_file_id: FILE_ID,
    };
    // Before approval nothing is written.
    const early = await financeBillsHandlers.expense_request_create(staged, ORG);
    expect(early.success).toBe(false);
    expect(store.insertExpenseRequest).not.toHaveBeenCalled();

    const out = await financeBillsHandlers.expense_request_create({ ...RUN, ...staged }, ORG);
    expect(out.success).toBe(true);
    const row = store.insertExpenseRequest.mock.calls[0][0];
    expect(row).toMatchObject({
      amount: 12345,
      description: 'Workshop supplies',
      category: 'supplies',
      expense_date: '2026-11-28',
      notes: 'Vendor: Staples',
      receipt_url: 'https://files.example/receipt.pdf',
      status: 'submitted',
    });
    expect(row).not.toHaveProperty('created_via');
    expect(store.readWorkspaceFile).toHaveBeenCalledWith(FILE_ID, ORG);
    expect(out.message).toContain('$123.45');
    expect(dollars(row.amount)).toBe('$123.45');
  });

  it('refuses a receipt that is not a file of this workspace, and a dollar amount', async () => {
    store.readWorkspaceFile.mockResolvedValue({ row: null, error: null });
    const foreign = await financeBillsHandlers.expense_request_create(
      { ...RUN, description: 'Paper', amount_cents: 500, source_file_id: FILE_ID },
      ORG,
    );
    expect(foreign.success).toBe(false);
    const dollarsSent = await financeBillsHandlers.expense_request_create(
      { ...RUN, description: 'Paper', amount_cents: 123.45 },
      ORG,
    );
    expect(dollarsSent.success).toBe(false);
    expect(store.insertExpenseRequest).not.toHaveBeenCalled();
  });

  it('a blank date from an intake form is treated as no date', async () => {
    store.insertExpenseRequest.mockResolvedValue({ row: { id: 'req' }, error: null });
    const out = await financeBillsHandlers.expense_request_create(
      { ...RUN, description: 'Paper', amount_cents: 500, expense_date: null },
      ORG,
    );
    expect(out.success).toBe(true);
    expect(store.insertExpenseRequest.mock.calls[0][0]).toMatchObject({ expense_date: null });
  });
});
