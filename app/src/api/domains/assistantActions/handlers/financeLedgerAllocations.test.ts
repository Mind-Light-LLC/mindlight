import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financialHandlers } from './financials';
import { financeLedgerAllocationHandlers } from './financeLedgerAllocations';

const mocks = vi.hoisted(() => ({
  updateWhere: vi.fn(),
  listBudgets: vi.fn(),
  createBudget: vi.fn(),
  listGrants: vi.fn(),
  listPrograms: vi.fn(),
  listForNonprofit: vi.fn(),
  propose: vi.fn(),
  update: vi.fn(),
  approve: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    updateWhere: (...args: unknown[]) => mocks.updateWhere(...args),
  },
}));

vi.mock('../../financials', () => ({
  financialsApi: {
    listBudgets: (...args: unknown[]) => mocks.listBudgets(...args),
    createBudget: (...args: unknown[]) => mocks.createBudget(...args),
  },
}));

vi.mock('../../grants', () => ({
  grantsApi: {
    list: (...args: unknown[]) => mocks.listGrants(...args),
  },
  grantAllocationsApi: {
    listForNonprofit: (...args: unknown[]) => mocks.listForNonprofit(...args),
    propose: (...args: unknown[]) => mocks.propose(...args),
    update: (...args: unknown[]) => mocks.update(...args),
    approve: (...args: unknown[]) => mocks.approve(...args),
  },
}));

vi.mock('../../programs', () => ({
  programsApi: {
    list: (...args: unknown[]) => mocks.listPrograms(...args),
  },
}));

const NP = 'org-99';

describe('financeLedgerAllocationHandlers', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listGrants.mockResolvedValue({
      data: [
        {
          id: 'g-1',
          grant_name: 'California Community Resilience',
          funder_name: 'Bay Trust',
          amount_requested: 60000,
          status: 'awarded',
        },
        {
          id: 'g-draft',
          grant_name: 'Unsubmitted Application',
          funder_name: 'Other Fund',
          amount_requested: 25000,
          status: 'drafting',
        },
      ],
      error: null,
    });
    mocks.listPrograms.mockResolvedValue({
      data: {
        programs: [
          { id: 'p-1', name: 'Food Pantry' },
          { id: 'p-2', name: 'Youth Legal Aid' },
        ],
      },
      error: null,
    });
    mocks.listForNonprofit.mockResolvedValue({
      data: [
        {
          id: 'alloc-1',
          nonprofit_id: NP,
          grant_id: 'g-1',
          program_id: 'p-1',
          allocated_amount: 20000,
          status: 'proposed',
        },
      ],
      error: null,
    });
    mocks.propose.mockResolvedValue({
      data: {
        id: 'alloc-2',
        nonprofit_id: NP,
        grant_id: 'g-1',
        program_id: 'p-2',
        allocated_amount: 15000,
        status: 'proposed',
      },
      error: null,
    });
    mocks.update.mockResolvedValue({
      data: {
        id: 'alloc-1',
        nonprofit_id: NP,
        grant_id: 'g-1',
        program_id: 'p-1',
        allocated_amount: 28000,
        status: 'proposed',
      },
      error: null,
    });
    mocks.approve.mockResolvedValue({
      data: {
        id: 'alloc-1',
        nonprofit_id: NP,
        grant_id: 'g-1',
        program_id: 'p-1',
        allocated_amount: 28000,
        status: 'approved',
      },
      error: null,
    });
    mocks.listBudgets.mockResolvedValue({
      data: [
        { id: 'b-active', name: 'FY2026 Plan', status: 'active', total_amount: 250000 },
        { id: 'b-draft', name: 'FY2027 Proposed Plan', status: 'draft', total_amount: 310000 },
      ],
      error: null,
    });
    mocks.createBudget.mockResolvedValue({
      data: { id: 'b-new', status: 'draft' },
      error: null,
    });
    mocks.updateWhere.mockResolvedValue({
      data: [{ id: 'b-draft', status: 'active' }],
      error: null,
    });
  });

  it('proposes, updates, and approves grant allocations fail-closed through financialHandlers', async () => {
    const created = await financialHandlers.grant_allocation_upsert(
      {
        grant_id: 'g-1',
        program_id: 'p-2',
        allocated_amount: 15000,
        cost_category: 'Casework',
      },
      NP,
    );
    expect(created.success).toBe(true);
    expect(mocks.propose).toHaveBeenCalledWith(
      expect.objectContaining({
        nonprofit_id: NP,
        grant_id: 'g-1',
        program_id: 'p-2',
        allocated_amount: 15000,
        cost_category: 'Casework',
      }),
      60000,
    );
    expect(created.message).toContain('Youth Legal Aid');

    const updatedAndApproved = await financeLedgerAllocationHandlers.grant_allocation_upsert(
      {
        allocation_id: 'alloc-1',
        grant_id: 'g-1',
        program_id: 'p-1',
        allocated_amount: 28000,
        approve: true,
      },
      NP,
    );
    expect(updatedAndApproved.success).toBe(true);
    expect(mocks.update).toHaveBeenCalledWith('alloc-1', {
      program_id: 'p-1',
      allocated_amount: 28000,
    });
    expect(mocks.approve).toHaveBeenCalledWith('alloc-1');
  });

  it('refuses invalid amounts, non-awarded grants, over-ceiling allocations, and @api errors fail-closed', async () => {
    const zero = await financeLedgerAllocationHandlers.grant_allocation_upsert(
      { grant_id: 'g-1', program_id: 'p-2', allocated_amount: 0 },
      NP,
    );
    expect(zero.success).toBe(false);
    expect(mocks.propose).not.toHaveBeenCalled();

    const nonAwarded = await financeLedgerAllocationHandlers.grant_allocation_upsert(
      { grant_id: 'g-draft', program_id: 'p-2', allocated_amount: 5000 },
      NP,
    );
    expect(nonAwarded.success).toBe(false);
    expect(nonAwarded.message).toContain('not awarded');

    const overCeiling = await financeLedgerAllocationHandlers.grant_allocation_upsert(
      { grant_id: 'g-1', program_id: 'p-2', allocated_amount: 45000 },
      NP,
    );
    expect(overCeiling.success).toBe(false);
    expect(overCeiling.message).toContain('exceeds the grant ceiling');
    expect(mocks.propose).not.toHaveBeenCalled();

    mocks.propose.mockResolvedValueOnce({ data: null, error: { message: 'RLS denied insert' } });
    const apiErr = await financeLedgerAllocationHandlers.grant_allocation_upsert(
      { grant_id: 'g-1', program_id: 'p-2', allocated_amount: 10000 },
      NP,
    );
    expect(apiErr.success).toBe(false);
    expect(apiErr.message).toContain('RLS denied insert');
  });

  it('creates draft budgets, creates and approves active budgets, and approves draft budgets fail-closed', async () => {
    const draft = await financialHandlers.budget_create_or_approve(
      {
        action: 'create_draft',
        name: 'FY2028 Draft Plan',
        fiscal_year: 2028,
        total_amount: 360000,
      },
      NP,
    );
    expect(draft.success).toBe(true);
    expect(mocks.createBudget).toHaveBeenCalledWith({
      nonprofit_id: NP,
      name: 'FY2028 Draft Plan',
      fiscal_year: 2028,
      period_start: '2028-01-01',
      period_end: '2028-12-31',
      status: 'draft',
      total_amount: 360000,
    });

    const approved = await financeLedgerAllocationHandlers.budget_create_or_approve(
      {
        action: 'approve',
        budget_id: 'b-draft',
      },
      NP,
    );
    expect(approved.success).toBe(true);
    expect(mocks.updateWhere).toHaveBeenCalledWith(
      'budgets',
      { id: 'b-active', nonprofit_id: NP },
      expect.objectContaining({ status: 'archived' }),
    );
    expect(mocks.updateWhere).toHaveBeenCalledWith(
      'budgets',
      { id: 'b-draft', nonprofit_id: NP },
      expect.objectContaining({ status: 'active' }),
    );

    mocks.createBudget.mockResolvedValueOnce({
      data: null,
      error: { message: 'Database rejected budget row' },
    });
    const failedCreate = await financeLedgerAllocationHandlers.budget_create_or_approve(
      {
        action: 'create_and_approve',
        fiscal_year: 2029,
        total_amount: 400000,
      },
      NP,
    );
    expect(failedCreate.success).toBe(false);
    expect(failedCreate.message).toContain('Database rejected budget row');
  });
});
