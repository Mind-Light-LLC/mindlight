import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financeBillsStore } from './financeBillsStore';
import { financeApprovalApi } from '../../approvals';
import type { FinanceApprovalState } from '../../approvals';

type Result = { data: unknown; error: { message: string } | null };
type Call = { table: string; steps: Array<[string, unknown[]]> };

const db = vi.hoisted(() => {
  const calls: Array<{ table: string; steps: Array<[string, unknown[]]> }> = [];
  const result: { next: { data: unknown; error: { message: string } | null } } = {
    next: { data: [], error: null },
  };
  /** A thenable query builder that records every step and resolves `result.next`. */
  const builder = (table: string) => {
    const call = { table, steps: [] as Array<[string, unknown[]]> };
    calls.push(call);
    const chain: Record<string, unknown> = {};
    for (const step of ['select', 'eq', 'limit', 'update', 'insert']) {
      chain[step] = (...args: unknown[]) => {
        call.steps.push([step, args]);
        return chain;
      };
    }
    chain.then = (resolve: (r: unknown) => unknown) => Promise.resolve(resolve(result.next));
    return chain;
  };
  return { calls, result, builder, getUser: vi.fn() };
});

const calls: Call[] = db.calls;
const getUser = db.getUser;
const setResult = (r: Result) => {
  db.result.next = r;
};

vi.mock('@api/client', () => ({
  default: {
    supabase: { from: (table: string) => db.builder(table), auth: { getUser: db.getUser } },
  },
}));
vi.mock('../../approvals', () => ({
  financeApprovalApi: { getState: vi.fn(), recordDecision: vi.fn() },
}));

const approvals = vi.mocked(financeApprovalApi);
const ID = '11111111-2222-3333-4444-555555555555';

const state = (overrides: Partial<FinanceApprovalState> = {}) =>
  ({
    revision: 3,
    content_hash: 'hash-3',
    policy_revision: 2,
    policy_hash: 'policy-2',
    block_reason: null,
    approved: true,
    ...overrides,
  }) as FinanceApprovalState;

beforeEach(() => {
  calls.length = 0;
  setResult({ data: [], error: null });
  vi.clearAllMocks();
});

describe('reads and writes are scoped to the caller org and bounded', () => {
  it('reads one vendor by id inside the org', async () => {
    setResult({ data: [{ id: ID, name: 'Acme' }], error: null });
    const out = await financeBillsStore.readVendor(ID, 'np-1');
    expect(out).toEqual({ row: { id: ID, name: 'Acme' }, error: null });
    expect(calls[0].table).toBe('vendors');
    expect(calls[0].steps).toContainEqual(['eq', ['id', ID]]);
    expect(calls[0].steps).toContainEqual(['eq', ['nonprofit_id', 'np-1']]);
    expect(calls[0].steps).toContainEqual(['limit', [1]]);
  });

  it('reads invoices and expense requests the same way', async () => {
    await financeBillsStore.readInvoice(ID, 'np-1');
    await financeBillsStore.readExpenseRequest(ID, 'np-1');
    expect(calls.map((c) => c.table)).toEqual(['vendor_invoices', 'expense_requests']);
    for (const call of calls) expect(call.steps).toContainEqual(['eq', ['nonprofit_id', 'np-1']]);
  });

  it('an update returns the changed row, stamps updated_at and stays in the org', async () => {
    setResult({ data: [{ id: ID }], error: null });
    const out = await financeBillsStore.updateInvoice(ID, 'np-1', { status: 'paid' });
    expect(out.row).toEqual({ id: ID });
    const update = calls[0].steps.find(([step]) => step === 'update');
    const values = (update?.[1][0] ?? {}) as Record<string, unknown>;
    expect(values.status).toBe('paid');
    expect(typeof values.updated_at).toBe('string');
    expect(calls[0].steps).toContainEqual(['eq', ['nonprofit_id', 'np-1']]);
    expect(calls[0].steps).toContainEqual(['limit', [1]]);
  });

  it('an update RLS filtered out comes back as no row, and an error as its message', async () => {
    expect((await financeBillsStore.updateVendor(ID, 'np-1', { notes: 'x' })).row).toBeNull();
    setResult({ data: null, error: { message: 'permission denied' } });
    expect(await financeBillsStore.insertVendor({ nonprofit_id: 'np-1', name: 'Acme' })).toEqual({
      row: null,
      error: 'permission denied',
    });
  });

  it('inserts return the new id with a bound', async () => {
    setResult({ data: [{ id: 'new' }], error: null });
    await financeBillsStore.insertInvoice({ nonprofit_id: 'np-1', vendor_id: ID });
    await financeBillsStore.insertExpenseRequest({ nonprofit_id: 'np-1', description: 'x' });
    for (const call of calls) expect(call.steps).toContainEqual(['limit', [1]]);
  });
});

describe('currentUserId', () => {
  it('returns the signed-in person, or null when auth fails', async () => {
    getUser.mockResolvedValueOnce({ data: { user: { id: 'user-1' } } });
    expect(await financeBillsStore.currentUserId()).toBe('user-1');
    getUser.mockRejectedValueOnce(new Error('offline'));
    expect(await financeBillsStore.currentUserId()).toBeNull();
  });
});

describe('recordDecision goes through the approval door pinned to the read revision', () => {
  const input = {
    nonprofitId: 'np-1',
    entityType: 'invoice' as const,
    entityId: ID,
    expectedRevision: 3,
    decision: 'approve' as const,
    note: null,
  };

  it('records with the state hash and policy it just read', async () => {
    approvals.getState.mockResolvedValue({ data: state(), error: null } as never);
    approvals.recordDecision.mockResolvedValue({ data: state(), error: null } as never);
    const out = await financeBillsStore.recordDecision(input);
    expect(out.error).toBeNull();
    expect(approvals.recordDecision).toHaveBeenCalledWith(
      expect.objectContaining({
        expectedRevision: 3,
        expectedContentHash: 'hash-3',
        expectedPolicyRevision: 2,
        expectedPolicyHash: 'policy-2',
        decision: 'approve',
      }),
    );
  });

  it('refuses as stale when the revision moved, without recording', async () => {
    approvals.getState.mockResolvedValue({ data: state({ revision: 4 }), error: null } as never);
    expect(await financeBillsStore.recordDecision(input)).toEqual({ state: null, error: 'stale' });
    expect(approvals.recordDecision).not.toHaveBeenCalled();
  });

  it('passes on a block reason and a failed read, without recording', async () => {
    approvals.getState.mockResolvedValue({
      data: state({ block_reason: 'Needs a second approver' }),
      error: null,
    } as never);
    expect((await financeBillsStore.recordDecision(input)).error).toBe('Needs a second approver');
    approvals.getState.mockResolvedValue({ data: null, error: { message: 'x' } } as never);
    expect((await financeBillsStore.recordDecision(input)).error).toMatch(/Nothing changed/);
    expect(approvals.recordDecision).not.toHaveBeenCalled();
  });

  it('reports a refused decision by its message', async () => {
    approvals.getState.mockResolvedValue({ data: state(), error: null } as never);
    approvals.recordDecision.mockResolvedValue({
      data: null,
      error: { message: 'reject needs a note' },
    } as never);
    expect((await financeBillsStore.recordDecision(input)).error).toBe('reject needs a note');
  });
});
