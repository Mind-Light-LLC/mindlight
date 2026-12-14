import { beforeEach, describe, expect, it, vi } from 'vitest';
import { expenseEntryApi, FinanceExpenseEntryError } from './index';
import type { RecordFinanceExpenseParams } from './expenseEntryTypes';

const transport = vi.hoisted(() => ({
  rpc: vi.fn<
    (name: string, input: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>
  >(),
}));
vi.mock('@api/client', () => ({ default: transport }));

const id = '00000000-0000-0000-0000-000000000001';
const programId = '00000000-0000-0000-0000-000000000501';
const allocationId = '00000000-0000-0000-0000-000000001001';
const grantId = '00000000-0000-0000-0000-000000000701';
const params: RecordFinanceExpenseParams = {
  nonprofitId: 'org-a',
  requestId: id,
  expense: {
    expenseDate: '2026-09-10',
    amount: '12.34',
    currency: 'USD',
    payee: 'Vendor A',
    functionType: 'program',
    programId,
    fundType: 'unrestricted',
    category: 'supplies',
  },
};
function transaction(patch: Record<string, unknown> = {}) {
  return {
    id,
    nonprofit_id: 'org-a',
    source: 'manual',
    external_type: 'manual_expense',
    external_id: `manual-expense:${id}`,
    transaction_type: 'expense',
    transaction_date: '2026-09-10',
    amount: '-12.34',
    currency: 'USD',
    vendor_name: 'Vendor A',
    vendor_id: null,
    function_type: 'program',
    fund_type: 'unrestricted',
    program_id: programId,
    allocation_id: null,
    grant_id: null,
    category: 'supplies',
    receipt_url: null,
    memo: null,
    status: 'pending',
    allowability_status: 'needs_review',
    approved_by: null,
    approved_at: null,
    reconciled_at: null,
    reconciliation_meta: {
      manual_expense: {
        version: 1,
        actor_id: id,
        recorded_at: '2026-09-10T10:00:00Z',
        basis: 'recorded_unreconciled',
        allocation_check: { state: 'unallocated', basis: 'recorded_unreconciled' },
      },
    },
    ...patch,
  };
}
function respond(row: Record<string, unknown> = transaction(), duplicate = false) {
  transport.rpc.mockResolvedValue({ data: { transaction: row, duplicate }, error: null });
}

beforeEach(() => {
  vi.clearAllMocks();
  respond();
});

describe('expenseEntryApi.record', () => {
  it('preserves exact amount text, identity, dimensions and pending review state', async () => {
    const result = await expenseEntryApi.record(params);
    expect(transport.rpc).toHaveBeenCalledWith('record_finance_expense', {
      p_nonprofit_id: 'org-a',
      p_request_id: id,
      p_expense: {
        expense_date: '2026-09-10',
        amount: '12.34',
        currency: 'USD',
        payee: 'Vendor A',
        function_type: 'program',
        program_id: programId,
        fund_type: 'unrestricted',
        category: 'supplies',
        vendor_id: null,
        allocation_id: null,
        receipt_url: null,
        memo: null,
      },
    });
    expect(result.error).toBeNull();
    expect(result.data?.transaction.amount).toBe('-12.34');
    expect(result.data?.transaction.allowability_status).toBe('needs_review');
    expect(result.data?.transaction.reconciliation_meta.manual_expense.basis).toBe(
      'recorded_unreconciled',
    );
  });

  it('compares exact decimal amounts without multiplying major units', async () => {
    respond(transaction({ amount: '-12.30' }));
    const result = await expenseEntryApi.record({
      ...params,
      expense: { ...params.expense, amount: '12.3' },
    });
    expect(result.data?.transaction.amount).toBe('-12.30');
    expect(transport.rpc.mock.calls[0][1]).toMatchObject({ p_expense: { amount: '12.3' } });
  });

  it('normalizes UUID letter case while preserving the caller request identity', async () => {
    const requestId = 'a0000000-0000-0000-0000-000000000001';
    respond(transaction({ external_id: `manual-expense:${requestId}` }));
    expect(
      (await expenseEntryApi.record({ ...params, requestId: requestId.toUpperCase() })).error,
    ).toBeNull();
    expect(transport.rpc.mock.calls[0][1].p_request_id).toBe(requestId);
  });

  it('keeps deterministic needs_review refusal details and discards accompanying data', async () => {
    transport.rpc.mockResolvedValue({
      data: { transaction: transaction(), duplicate: false },
      error: {
        code: '23514',
        message: 'Allocation currency needs review.',
        details: 'needs_review: allocation_evidence',
      },
    });
    const result = await expenseEntryApi.record(params);
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(FinanceExpenseEntryError);
    expect(result.error).toMatchObject({
      code: '23514',
      details: 'needs_review: allocation_evidence',
      outcome: 'refused',
      requiresReview: true,
    });
  });

  it('keeps network failure uncertain and reuses the supplied request id on retry', async () => {
    transport.rpc.mockRejectedValueOnce(new Error('Connection dropped'));
    const first = await expenseEntryApi.record(params);
    expect(first).toMatchObject({
      data: null,
      error: { message: 'Connection dropped', outcome: 'unknown' },
    });
    respond(transaction(), true);
    expect((await expenseEntryApi.record(params)).data?.duplicate).toBe(true);
    expect(transport.rpc.mock.calls.map((call) => call[1].p_request_id)).toEqual([id, id]);
  });

  it.each([
    { amount: -12.34 },
    { amount: '-1234.00' },
    { amount: '-12.340' },
    { amount: '-0.00' },
    { currency: '' },
    { currency: 'EUR' },
    { nonprofit_id: 'org-b' },
    { external_id: 'another-request' },
    { source: 'quickbooks' },
    { transaction_type: 'income' },
    { vendor_name: 'Another payee' },
    { program_id: null },
    { allocation_id: allocationId },
    { fund_type: 'temporarily_restricted' },
    { function_type: 'management' },
    { status: 'approved' },
    { allowability_status: 'allowed' },
    { approved_by: id },
    { reconciled_at: '2026-09-10T10:00:00Z' },
    { reconciliation_meta: {} },
    { id: 'not-a-uuid' },
    { transaction_date: '2026-02-30' },
  ])('refuses an unverifiable receipt instead of reporting a save: %j', async (patch) => {
    respond(transaction(patch));
    expect(await expenseEntryApi.record(params)).toMatchObject({
      data: null,
      error: { code: 'EXPENSE_RECEIPT_UNVERIFIED', outcome: 'unknown' },
    });
  });

  it.each([
    null,
    {},
    { transaction: transaction() },
    { transaction: transaction(), duplicate: 'true' },
  ])('refuses malformed RPC data: %j', async (data) => {
    transport.rpc.mockResolvedValue({ data, error: null });
    const result = await expenseEntryApi.record(params);
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(FinanceExpenseEntryError);
  });

  it('retains the current state on a verified duplicate receipt', async () => {
    respond(
      transaction({
        status: 'approved',
        allowability_status: 'allowed',
        approved_by: id,
        approved_at: '2026-09-10T11:00:00Z',
      }),
      true,
    );
    const result = await expenseEntryApi.record(params);
    expect(result.error).toBeNull();
    expect(result.data).toMatchObject({
      duplicate: true,
      transaction: { status: 'approved', allowability_status: 'allowed' },
    });
  });

  it('refuses missing nullable fields instead of filling in unknown record values', async () => {
    const row: Record<string, unknown> = transaction();
    delete row.vendor_id;
    respond(row);
    expect(await expenseEntryApi.record(params)).toMatchObject({
      data: null,
      error: { outcome: 'unknown' },
    });
  });

  it('retains an explicit allocation check without turning it into approval', async () => {
    const row = transaction({
      allocation_id: allocationId,
      grant_id: grantId,
      fund_type: 'temporarily_restricted',
      reconciliation_meta: {
        manual_expense: {
          version: 1,
          actor_id: id,
          recorded_at: '2026-09-10T10:00:00Z',
          basis: 'recorded_unreconciled',
          allocation_check: {
            state: 'matched_at_entry',
            basis: 'local_recorded_linked_expenses',
            allocation_id: allocationId,
            grant_id: grantId,
            scope_hash: 'a'.repeat(64),
            allocation_updated_at: '2026-09-10T09:00:00Z',
            currency: 'USD',
            allocation_amount_major: '100.00',
            previously_recorded_major: '0',
            proposed_major: '12.34',
            remaining_after_major: '87.66',
            linked_record_count: 0,
          },
        },
      },
    });
    respond(row);
    const restricted = {
      ...params,
      expense: { ...params.expense, allocationId, fundType: 'temporarily_restricted' as const },
    };
    const result = await expenseEntryApi.record(restricted);
    expect(result.error).toBeNull();
    expect(result.data?.transaction.allowability_status).toBe('needs_review');
    respond({ ...row, grant_id: null });
    expect((await expenseEntryApi.record(restricted)).data).toBeNull();
  });
});
