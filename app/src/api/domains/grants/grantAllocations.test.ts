import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GrantAllocation } from './grantAllocations.types';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  rpc: vi.fn(),
  from: vi.fn(),
}));

vi.mock('../../client', () => ({
  api: {
    rpc: mocks.rpc,
    supabase: {
      auth: { getUser: mocks.getUser },
      from: mocks.from,
    },
  },
}));

import {
  approveAllocation,
  grantAllocationsApi,
  listAllocationsForGrant,
  listAllocationsForNonprofit,
  listAllocationsForProgram,
  proposeAllocation,
  removeAllocation,
  retireAllocation,
  setAllocationCurrency,
  updateAllocation,
} from './grantAllocations';

function makeRow(overrides: Partial<GrantAllocation> = {}): GrantAllocation {
  return {
    id: 'alloc-1',
    nonprofit_id: 'org-1',
    grant_id: 'grant-1',
    program_id: 'prog-1',
    site_id: null,
    service_ref: null,
    allocated_amount: 15000,
    time_window_start: '2026-01-01',
    time_window_end: '2026-12-31',
    cost_category: 'Program Supplies',
    cost_categories: null,
    restriction_basis: 'Grant award budget',
    currency: null,
    currency_evidence: null,
    status: 'proposed',
    approved_by: null,
    approved_at: null,
    evidence: {},
    provenance: {},
    created_by: 'user-1',
    created_at: '2026-02-01T00:00:00Z',
    updated_at: '2026-02-01T00:00:00Z',
    ...overrides,
  };
}

describe('grantAllocationsApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
  });

  it('lists allocations including currency and currency_evidence columns and returns empty when signed out', async () => {
    const rows = [makeRow({ currency: 'USD', currency_evidence: { version: 1 } })];
    let selectedCols = '';
    mocks.from.mockReturnValue({
      select: (cols: string) => {
        selectedCols = cols;
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: async () => ({ data: rows, error: null }),
        };
        return chain;
      },
    });

    const byGrant = await listAllocationsForGrant('grant-1');
    expect(byGrant.data).toEqual(rows);
    expect(selectedCols).toContain('currency');
    expect(selectedCols).toContain('currency_evidence');

    expect((await listAllocationsForNonprofit('org-1')).data).toEqual(rows);
    expect((await listAllocationsForProgram('prog-1')).data).toEqual(rows);

    mocks.getUser.mockResolvedValueOnce({ data: { user: null } });
    expect((await listAllocationsForGrant('grant-1')).data).toEqual([]);
  });

  it('proposes, updates, retires, and removes allocations with validation and ceiling guard', async () => {
    const proposed = makeRow();
    let insertedPayload: Record<string, unknown> | null = null;
    mocks.from.mockImplementation(() => ({
      select: () => {
        const chain = {
          eq: () => chain,
          order: () => chain,
          limit: async () => ({
            data: [makeRow({ status: 'approved', allocated_amount: 40000 })],
            error: null,
          }),
        };
        return chain;
      },
      insert: (values: Record<string, unknown>) => {
        insertedPayload = values;
        return {
          select: () => ({
            single: async () => ({ data: proposed, error: null }),
          }),
        };
      },
      update: (values: Record<string, unknown>) => ({
        eq: () => ({
          select: () => ({
            single: async () => ({ data: { ...proposed, ...values }, error: null }),
          }),
        }),
      }),
      delete: () => ({
        eq: async () => ({ error: null }),
      }),
    }));

    const overCeiling = await proposeAllocation(
      {
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        program_id: 'prog-1',
        allocated_amount: 20000,
      },
      50000,
    );
    expect(overCeiling.error?.message).toContain('$10,000');

    const created = await proposeAllocation(
      {
        nonprofit_id: 'org-1',
        grant_id: 'grant-1',
        program_id: 'prog-1',
        allocated_amount: 10000,
        cost_category: 'Program Supplies',
        restriction_basis: 'Grant award budget',
        time_window_start: '2026-01-01',
        time_window_end: '2026-12-31',
      },
      50000,
    );
    expect(created.error).toBeNull();
    expect(insertedPayload).toMatchObject({
      cost_category: 'Program Supplies',
      restriction_basis: 'Grant award budget',
      time_window_start: '2026-01-01',
      time_window_end: '2026-12-31',
      status: 'proposed',
    });

    expect((await updateAllocation('alloc-1', {})).error?.message).toMatch(/Nothing to update/);
    const updated = await updateAllocation('alloc-1', {
      allocated_amount: 12000,
      cost_category: 'Direct Aid',
      restriction_basis: 'Amended award letter',
      time_window_start: '2026-02-01',
      time_window_end: '2026-11-30',
    });
    expect(updated.data?.cost_category).toBe('Direct Aid');

    const retired = await retireAllocation('alloc-1');
    expect(retired.data?.status).toBe('retired');

    const removed = await removeAllocation('alloc-1');
    expect(removed.error).toBeNull();
  });

  it('keeps backward-compatible approve(id) and chains set_finance_allocation_currency when nonprofitId is passed', async () => {
    const approvedNoCurrency = makeRow({
      status: 'approved',
      approved_by: 'user-1',
      approved_at: '2026-03-01T10:00:00Z',
      updated_at: '2026-03-01T10:00:00Z',
    });
    mocks.from.mockReturnValue({
      update: () => ({
        eq: () => ({
          select: () => ({
            single: async () => ({ data: approvedNoCurrency, error: null }),
          }),
        }),
      }),
    });

    const legacy = await approveAllocation('alloc-1');
    expect(legacy.error).toBeNull();
    expect(legacy.data?.status).toBe('approved');
    expect(mocks.rpc).not.toHaveBeenCalled();

    const stampedRow = {
      ...approvedNoCurrency,
      currency: 'USD',
      currency_evidence: { version: 1, kind: 'manual_entry', reference: 'Workspace approval' },
      updated_at: '2026-03-01T10:00:01Z',
      currency_evidence_current: true,
    };
    mocks.rpc.mockResolvedValueOnce({ data: stampedRow, error: null });

    const spendReady = await grantAllocationsApi.approve('alloc-1', {
      nonprofitId: 'org-1',
      currency: 'USD',
      evidenceReference: 'Workspace approval',
    });
    expect(spendReady.error).toBeNull();
    expect(spendReady.data?.currency).toBe('USD');
    expect(mocks.rpc).toHaveBeenCalledWith('set_finance_allocation_currency', {
      p_nonprofit_id: 'org-1',
      p_allocation_id: 'alloc-1',
      p_currency: 'USD',
      p_evidence_reference: 'Workspace approval',
      p_expected_updated_at: '2026-03-01T10:00:00Z',
    });
  });

  it('validates inputs and surfaces RPC errors on setAllocationCurrency', async () => {
    const missing = await setAllocationCurrency({
      nonprofitId: 'org-1',
      allocationId: 'alloc-1',
      evidenceReference: '',
      expectedUpdatedAt: '2026-03-01T10:00:00Z',
    });
    expect(missing.error?.message).toMatch(/required/i);
    expect(mocks.rpc).not.toHaveBeenCalled();

    mocks.rpc.mockResolvedValueOnce({
      data: null,
      error: { message: 'The allocation changed.' },
    });
    const conflict = await grantAllocationsApi.setCurrency({
      nonprofitId: 'org-1',
      allocationId: 'alloc-1',
      evidenceReference: 'Confirm USD',
      expectedUpdatedAt: '2026-03-01T10:00:00Z',
    });
    expect(conflict.data).toBeNull();
    expect(conflict.error?.message).toBe('The allocation changed.');

    mocks.rpc.mockResolvedValueOnce({
      data: { ...makeRow(), currency_evidence_current: false },
      error: null,
    });
    const staleEvidence = await grantAllocationsApi.setCurrency({
      nonprofitId: 'org-1',
      allocationId: 'alloc-1',
      evidenceReference: 'Confirm USD',
      expectedUpdatedAt: '2026-03-01T10:00:00Z',
    });
    expect(staleEvidence.data).toBeNull();
    expect(staleEvidence.error?.message).toMatch(/verified as current/i);
  });
});
