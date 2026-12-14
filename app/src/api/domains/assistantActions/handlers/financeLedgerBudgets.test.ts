import { beforeEach, describe, expect, it, vi } from 'vitest';
import { handleBudgetCreateOrApprove } from './financeLedgerBudgets';

const mocks = vi.hoisted(() => ({
  updateWhere: vi.fn(),
  listBudgets: vi.fn(),
  createBudget: vi.fn(),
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

describe('handleBudgetCreateOrApprove', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listBudgets.mockResolvedValue({
      data: [
        { id: 'b-active', name: 'FY2026 Plan', status: 'active', total_amount: 200000 },
        { id: 'b-draft', name: 'FY2027 Plan', status: 'draft', total_amount: 300000 },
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

  it('validates action, fiscal year, total amount, and period dates fail-closed', async () => {
    expect((await handleBudgetCreateOrApprove({}, 'org-1')).success).toBe(false);
    expect(
      (
        await handleBudgetCreateOrApprove(
          { action: 'create_draft', fiscal_year: 1990, total_amount: 1000 },
          'org-1',
        )
      ).success,
    ).toBe(false);
    expect(
      (
        await handleBudgetCreateOrApprove(
          { action: 'create_draft', fiscal_year: 2027, total_amount: 0 },
          'org-1',
        )
      ).success,
    ).toBe(false);
    expect(
      (
        await handleBudgetCreateOrApprove(
          {
            action: 'create_draft',
            fiscal_year: 2027,
            total_amount: 50000,
            period_start: '2027-12-31',
            period_end: '2027-01-01',
          },
          'org-1',
        )
      ).success,
    ).toBe(false);
    expect(mocks.createBudget).not.toHaveBeenCalled();
  });

  it('archives prior active budget when creating and approving a new active annual budget', async () => {
    const res = await handleBudgetCreateOrApprove(
      {
        action: 'create_and_approve',
        name: 'FY2027 Operating Plan',
        fiscal_year: 2027,
        total_amount: 350000,
      },
      'org-1',
    );

    expect(res.success).toBe(true);
    expect(mocks.updateWhere).toHaveBeenCalledWith(
      'budgets',
      { id: 'b-active', nonprofit_id: 'org-1' },
      expect.objectContaining({ status: 'archived' }),
    );
    expect(mocks.createBudget).toHaveBeenCalledWith({
      nonprofit_id: 'org-1',
      name: 'FY2027 Operating Plan',
      fiscal_year: 2027,
      period_start: '2027-01-01',
      period_end: '2027-12-31',
      status: 'active',
      total_amount: 350000,
    });
  });

  it('fails closed when approving an unknown or already active budget or when updateWhere errors', async () => {
    const alreadyActive = await handleBudgetCreateOrApprove(
      { action: 'approve', budget_id: 'b-active' },
      'org-1',
    );
    expect(alreadyActive.success).toBe(false);
    expect(alreadyActive.message).toContain('already active');

    mocks.updateWhere
      .mockResolvedValueOnce({ data: [{ id: 'b-active' }], error: null })
      .mockResolvedValueOnce({ data: null, error: { message: 'RLS denied budget approval' } });

    const failedApprove = await handleBudgetCreateOrApprove(
      { action: 'approve', budget_id: 'b-draft' },
      'org-1',
    );
    expect(failedApprove.success).toBe(false);
    expect(failedApprove.message).toContain('RLS denied budget approval');
  });
});
