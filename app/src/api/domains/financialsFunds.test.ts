import { beforeEach, describe, expect, it, vi } from 'vitest';

interface RecordedQuery {
  table: string;
  selects: string[];
  eqs: Array<[string, string]>;
  nullChecks: string[];
  orders: Array<[string, { ascending: boolean }]>;
}

const mocks = vi.hoisted(() => ({
  queries: [] as RecordedQuery[],
  create: vi.fn(),
  updateWhere: vi.fn(),
  upsert: vi.fn(),
  rpc: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    query: (table: string, build: (q: unknown) => unknown) => {
      const rec: RecordedQuery = {
        table,
        selects: [],
        eqs: [],
        nullChecks: [],
        orders: [],
      };
      const chain = {
        select(cols: string) {
          rec.selects.push(cols);
          return chain;
        },
        eq(col: string, val: string) {
          rec.eqs.push([col, val]);
          return chain;
        },
        is(col: string, _val: null) {
          rec.nullChecks.push(col);
          return chain;
        },
        order(col: string, opts: { ascending: boolean }) {
          rec.orders.push([col, opts]);
          return chain;
        },
      };
      build(chain);
      mocks.queries.push(rec);
      return Promise.resolve({ data: [{ id: `${table}-1` }], error: null });
    },
    create: (...args: unknown[]) => mocks.create(...args),
    updateWhere: (...args: unknown[]) => mocks.updateWhere(...args),
    upsert: (...args: unknown[]) => mocks.upsert(...args),
    rpc: (...args: unknown[]) => mocks.rpc(...args),
  },
}));

import { financialsFundsApi, type NamedFundBalanceRow } from './financialsFunds';

describe('financialsFundsApi', () => {
  beforeEach(() => {
    mocks.queries.length = 0;
    mocks.create.mockReset().mockResolvedValue({ data: { id: 'fund-1' }, error: null });
    mocks.updateWhere.mockReset().mockResolvedValue({ error: null });
    mocks.upsert.mockReset().mockResolvedValue({ data: { id: 'close-1' }, error: null });
    mocks.rpc.mockReset().mockResolvedValue({ data: [], error: null });
  });

  it('scopes listFunds, listFundClassBalances, and listNamedFundBalances to nonprofit_id', async () => {
    await financialsFundsApi.listFunds('org-42');
    await financialsFundsApi.listFundClassBalances('org-42');
    const rollupRes = await financialsFundsApi.listNamedFundBalances('org-42');
    const rows: NamedFundBalanceRow[] = rollupRes.data ?? [];
    expect(Array.isArray(rows)).toBe(true);

    expect(mocks.queries[0]).toEqual({
      table: 'nonprofit_funds',
      selects: ['*'],
      eqs: [['nonprofit_id', 'org-42']],
      nullChecks: [],
      orders: [['created_at', { ascending: false }]],
    });
    expect(mocks.queries[1]).toEqual({
      table: 'v_fund_class_balances',
      selects: ['*'],
      eqs: [['nonprofit_id', 'org-42']],
      nullChecks: [],
      orders: [['fund_class', { ascending: true }]],
    });
    expect(mocks.rpc).toHaveBeenCalledWith('list_named_fund_balances', {
      p_nonprofit_id: 'org-42',
    });
  });

  it('creates and tenant-updates funds on nonprofit_funds', async () => {
    await financialsFundsApi.createFund({ nonprofit_id: 'org-42', name: 'Reserve' });
    expect(mocks.create).toHaveBeenCalledWith('nonprofit_funds', {
      nonprofit_id: 'org-42',
      name: 'Reserve',
    });

    await financialsFundsApi.updateFund('fund-9', 'org-42', { balance: 15000 });
    expect(mocks.updateWhere).toHaveBeenCalledWith(
      'nonprofit_funds',
      { id: 'fund-9', nonprofit_id: 'org-42' },
      { balance: 15000 },
    );
  });

  it('filters soft-deleted rows out of listNetAssetReleases', async () => {
    await financialsFundsApi.listNetAssetReleases('org-42');
    expect(mocks.queries[0]).toEqual({
      table: 'net_asset_releases',
      selects: ['id, fund_id, amount, released_on, satisfied_by, note, deleted_at'],
      eqs: [['nonprofit_id', 'org-42']],
      nullChecks: ['deleted_at'],
      orders: [['released_on', { ascending: false }]],
    });
  });

  it('re-exports financeCloseItemsApi methods for financialsApi callers', async () => {
    await financialsFundsApi.listFinanceCloseItems('org-42', 'board_close', '2026-10');
    expect(mocks.queries[0]?.table).toBe('finance_close_items');

    await financialsFundsApi.upsertFinanceCloseItem({
      nonprofitId: 'org-42',
      workbench: 'board_close',
      scopeKey: '2026-10',
      itemKey: 'bank-reconciliation',
      completed: true,
    });
    expect(mocks.upsert).toHaveBeenCalledWith(
      'finance_close_items',
      expect.objectContaining({
        nonprofit_id: 'org-42',
        workbench: 'board_close',
        scope_key: '2026-10',
        item_key: 'bank-reconciliation',
        completed: true,
      }),
      { onConflict: 'nonprofit_id,workbench,scope_key,item_key' },
    );
  });
});
