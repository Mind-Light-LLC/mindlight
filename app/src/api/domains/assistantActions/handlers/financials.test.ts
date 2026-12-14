import { beforeEach, describe, expect, it, vi } from 'vitest';
import { financialHandlers } from './financials';
import { financeLedgerAllocationHandlers } from './financeLedgerAllocations';
import { financeLedgerEditHandlers } from './financeLedgerEdit';
import { financialsApi } from '../../financials';

vi.mock('../../financials', () => ({
  financialsApi: {
    createExpenseRequest: vi.fn(),
    createVendor: vi.fn(),
    createRecurringExpense: vi.fn(),
    listTransactions: vi.fn(),
    listFunds: vi.fn(),
    updateTransaction: vi.fn(),
  },
}));
vi.mock('@api/client', () => ({ default: { query: vi.fn(), updateWhere: vi.fn() } }));

const NP = 'np-1';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('financialHandlers', () => {
  it('maps every ledger edit handler to a lazy entry the approval path runs', async () => {
    for (const name of [
      ...Object.keys(financeLedgerEditHandlers),
      ...Object.keys(financeLedgerAllocationHandlers),
    ]) {
      expect(typeof financialHandlers[name]).toBe('function');
    }
    // A bad request is refused by the real handler after it loads.
    const out = await financialHandlers.transaction_update({}, NP);
    expect(out.success).toBe(false);
    expect(out.message).toContain('transaction id');
  });

  it('scopes a new vendor to the org and reminds about the W-9', async () => {
    vi.mocked(financialsApi.createVendor).mockResolvedValue({
      data: { id: 'v1' },
      error: null,
    } as never);
    const out = await financialHandlers['sid-vendor-add']({ name: 'Acme' }, NP);
    expect(out.success).toBe(true);
    expect(vi.mocked(financialsApi.createVendor).mock.calls[0][0]).toMatchObject({
      nonprofit_id: NP,
      name: 'Acme',
    });
    const sent = vi.mocked(financialsApi.createVendor).mock.calls[0][0] as Record<string, unknown>;
    for (const notAColumn of ['created_via', 'vendor_type', 'w9_on_file']) {
      expect(sent).not.toHaveProperty(notAColumn);
    }
    expect(out.message).toContain('W-9');
  });

  it('legacy expense intake stores integer cents and shows dollars, never a 0', async () => {
    vi.mocked(financialsApi.createExpenseRequest).mockResolvedValue({
      data: { id: 'e1' },
      error: null,
    } as never);
    const out = await financialHandlers['sid-expense-intake'](
      { description: 'Workshop supplies', amount_cents: 12345 },
      NP,
    );
    expect(out.success).toBe(true);
    const sent = vi.mocked(financialsApi.createExpenseRequest).mock.calls[0][0] as Record<
      string,
      unknown
    >;
    expect(sent).toMatchObject({ nonprofit_id: NP, amount: 12345, status: 'submitted' });
    expect(sent).not.toHaveProperty('created_via');
    expect(out.message).toContain('$123.45');

    vi.mocked(financialsApi.createExpenseRequest).mockClear();
    for (const bad of [{ vendor: 'Staples' }, { description: 'Paper', amount: 123.45 }]) {
      const refused = await financialHandlers['sid-expense-intake'](bad, NP);
      expect(refused.success).toBe(false);
    }
    expect(financialsApi.createExpenseRequest).not.toHaveBeenCalled();
  });

  it('keeps an unknown overhead category as other', async () => {
    vi.mocked(financialsApi.createRecurringExpense).mockResolvedValue({
      data: {},
      error: null,
    } as never);
    await financialHandlers['sid-overhead-setup']({ name: 'Rent', category: 'Yachts' }, NP);
    expect(vi.mocked(financialsApi.createRecurringExpense).mock.calls[0][0]).toMatchObject({
      nonprofit_id: NP,
      category: 'other',
      frequency: 'monthly',
    });
  });

  it('reports a transactions read failure instead of an empty ledger', async () => {
    vi.mocked(financialsApi.listTransactions).mockResolvedValue({
      data: null,
      error: new Error('offline'),
    } as never);
    const out = await financialHandlers['financial-transactions']({}, NP);
    expect(out.success).toBe(false);
  });

  it('refuses expense attribution without a transaction id', async () => {
    const out = await financialHandlers.propose_expense_attribution({}, NP);
    expect(out.success).toBe(false);
    expect(financialsApi.updateTransaction).not.toHaveBeenCalled();
  });
});
