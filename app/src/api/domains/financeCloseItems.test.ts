import { beforeEach, describe, expect, it, vi } from 'vitest';

interface RecordedCloseQuery {
  table: string;
  selects: string[];
  eqs: Array<[string, string]>;
  nullChecks: string[];
  orders: Array<[string, { ascending: boolean }]>;
}

const mocks = vi.hoisted(() => ({
  queries: [] as RecordedCloseQuery[],
  queryResult: { data: [] as unknown[], error: null as unknown },
  upsert: vi.fn(),
}));

vi.mock('@api/client', () => ({
  default: {
    query: (table: string, build: (q: unknown) => unknown) => {
      const rec: RecordedCloseQuery = {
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
      return Promise.resolve(mocks.queryResult);
    },
    upsert: (...args: unknown[]) => mocks.upsert(...args),
  },
}));

import { financeCloseItemsApi } from './financeCloseItems';

describe('financeCloseItemsApi', () => {
  beforeEach(() => {
    mocks.queries.length = 0;
    mocks.queryResult = {
      data: [
        {
          id: 'ci-1',
          nonprofit_id: 'org-1',
          workbench: 'board_close',
          scope_key: '2026-10',
          item_key: 'uncoded-charges',
          completed: true,
          target_date: null,
          note: null,
          updated_by: null,
          created_at: '2026-11-30T00:00:00Z',
          updated_at: '2026-11-30T00:00:00Z',
          deleted_at: null,
        },
      ],
      error: null,
    };
    mocks.upsert.mockReset().mockResolvedValue({
      data: {
        id: 'ci-2',
        nonprofit_id: 'org-1',
        workbench: 'audit_voucher',
        scope_key: 'org',
        item_key: 'r-high',
        completed: true,
        target_date: null,
        note: 'INV-884',
        updated_by: 'user-1',
        created_at: '2026-11-30T00:00:00Z',
        updated_at: '2026-11-30T00:00:00Z',
        deleted_at: null,
      },
      error: null,
    });
  });

  it('lists active close items scoped by nonprofit_id, workbench, and scope_key', async () => {
    const res = await financeCloseItemsApi.listFinanceCloseItems('org-1', 'board_close', '2026-10');
    expect(res.error).toBeNull();
    expect(res.data).toHaveLength(1);
    expect(res.data[0]?.item_key).toBe('uncoded-charges');
    expect(mocks.queries[0]).toEqual({
      table: 'finance_close_items',
      selects: [
        'id, nonprofit_id, workbench, scope_key, item_key, completed, target_date, note, updated_by, created_at, updated_at, deleted_at',
      ],
      eqs: [
        ['nonprofit_id', 'org-1'],
        ['workbench', 'board_close'],
        ['scope_key', '2026-10'],
      ],
      nullChecks: ['deleted_at'],
      orders: [['item_key', { ascending: true }]],
    });
  });

  it('defaults blank scopeKey to org and handles null data or errors cleanly', async () => {
    mocks.queryResult = { data: null as unknown as unknown[], error: new Error('read denied') };
    const res = await financeCloseItemsApi.listFinanceCloseItems('org-1', 'up_next_deadline', '  ');
    expect(res.data).toEqual([]);
    expect(res.error).toBeInstanceOf(Error);
    expect(mocks.queries[0]?.eqs).toContainEqual(['scope_key', 'org']);
  });

  it('upserts close items on the compound conflict key and normalizes blank strings to null', async () => {
    const res = await financeCloseItemsApi.upsertFinanceCloseItem({
      nonprofitId: 'org-1',
      workbench: 'audit_voucher',
      scopeKey: '  ',
      itemKey: ' r-high ',
      completed: true,
      targetDate: '   ',
      note: ' INV-884 ',
      updatedBy: 'user-1',
    });

    expect(res.error).toBeNull();
    expect(res.data?.note).toBe('INV-884');
    expect(mocks.upsert).toHaveBeenCalledWith(
      'finance_close_items',
      {
        nonprofit_id: 'org-1',
        workbench: 'audit_voucher',
        scope_key: 'org',
        item_key: 'r-high',
        completed: true,
        target_date: null,
        note: 'INV-884',
        updated_by: 'user-1',
        deleted_at: null,
      },
      { onConflict: 'nonprofit_id,workbench,scope_key,item_key' },
    );

    mocks.upsert.mockResolvedValueOnce({ data: null, error: new Error('write denied') });
    const errRes = await financeCloseItemsApi.upsertFinanceCloseItem({
      nonprofitId: 'org-1',
      workbench: 'tax_990',
      scopeKey: '2026',
      itemKey: 'part-iii',
    });
    expect(errRes.data).toBeNull();
    expect(errRes.error).toBeInstanceOf(Error);
  });
});
