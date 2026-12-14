import { describe, expect, it, vi } from 'vitest';

vi.mock('../../client', () => ({ api: { supabase: {} } }));

import {
  createStakeholderWorkspacesApi,
  type DbRecord,
  type DbResult,
  type StakeholderWorkspacesDb,
  type WorkspaceQueryBuilder,
} from './stakeholderWorkspacesApi';
import { StakeholderWorkspaceError } from './types';

interface Call {
  table: string;
  ops: Array<[string, ...unknown[]]>;
}

function fakeDb(results: DbResult[], userId: string | null = 'user-1') {
  const calls: Call[] = [];
  const queue = [...results];
  const db: StakeholderWorkspacesDb = {
    auth: { getUser: async () => ({ data: { user: userId ? { id: userId } : null } }) },
    from(table: string) {
      const call: Call = { table, ops: [] };
      calls.push(call);
      const builder: WorkspaceQueryBuilder = {
        select: (c?: string) => (call.ops.push(['select', c]), builder),
        insert: (v: DbRecord | DbRecord[]) => (call.ops.push(['insert', v]), builder),
        update: (v: DbRecord) => (call.ops.push(['update', v]), builder),
        upsert: (v: DbRecord[], o: { onConflict: string }) => (
          call.ops.push(['upsert', v, o]),
          builder
        ),
        eq: (c: string, v: unknown) => (call.ops.push(['eq', c, v]), builder),
        is: (c: string, v: null) => (call.ops.push(['is', c, v]), builder),
        order: (c: string, o?: unknown) => (call.ops.push(['order', c, o]), builder),
        limit: (n: number) => (call.ops.push(['limit', n]), builder),
        then: (onOk, onErr) =>
          Promise.resolve(queue.shift() ?? { data: [], error: null }).then(onOk, onErr),
      };
      return builder;
    },
  };
  return { db, calls };
}

const WS_ROW = {
  id: 'ws-1',
  workspace_scope_id: 'principal-uuid-1',
  scope_kind: 'principal',
  slug: 'pantry-partners',
  label: 'Pantry partners',
  icon_name: 'Layers',
  color_id: 'iris',
  source_mode: 'csv',
  schema_columns: [{ key: 'amount', label: 'Amount', type: 'currency' }, { bad: true }],
  provenance_summary: 'Workspace record',
  sort_order: 0,
  created_by: 'user-1',
  created_at: '2026-12-05T00:00:00Z',
  updated_at: '2026-12-05T00:00:00Z',
};

describe('stakeholderWorkspacesApi', () => {
  it('lists and creates workspaces scoped cleanly without requiring nonprofit_id', async () => {
    const { db, calls } = fakeDb([
      { data: [WS_ROW], error: null },
      { data: [WS_ROW], error: null },
    ]);
    const api = createStakeholderWorkspacesApi(() => db);
    const list = await api.listCustomWorkspaces('principal-uuid-1');
    expect(list[0]).toMatchObject({ id: 'ws-1', scopeKind: 'principal', sourceMode: 'csv' });
    await api.createCustomWorkspace({
      workspaceScopeId: 'mind-light-test-nonprofit',
      scopeKind: 'nonprofit',
      label: '  Pantry Partners!  ',
    });
    const insert = calls[1].ops.find((op) => op[0] === 'insert')?.[1] as DbRecord;
    expect(insert).toMatchObject({
      workspace_scope_id: 'mind-light-test-nonprofit',
      slug: 'pantry-partners',
      created_by: 'user-1',
    });
  });

  it('validates missing scope, unauthenticated writes, and query errors', async () => {
    const { db } = fakeDb([]);
    const api = createStakeholderWorkspacesApi(() => db);
    await expect(api.listCustomWorkspaces(null)).rejects.toMatchObject({ code: 'missing_scope' });
    await expect(api.listCardLayouts('  ', 'home')).rejects.toBeInstanceOf(
      StakeholderWorkspaceError,
    );

    const anonApi = createStakeholderWorkspacesApi(() => fakeDb([], null).db);
    await expect(
      anonApi.createCustomWorkspace({ workspaceScopeId: 's', scopeKind: 'principal', label: 'X' }),
    ).rejects.toMatchObject({ code: 'not_signed_in' });

    const failApi = createStakeholderWorkspacesApi(
      () => fakeDb([{ data: null, error: { message: 'permission denied' } }]).db,
    );
    await expect(failApi.listStoreRows('ws-1', 'scope')).rejects.toMatchObject({
      code: 'query_failed',
    });
  });

  it('imports CSV rows in chunks and upserts card layouts with span validation', async () => {
    const lines = ['Name,Amount', ...Array.from({ length: 501 }, (_, i) => `P${i},$${i + 1}`)];
    const { db, calls } = fakeDb([]);
    const api = createStakeholderWorkspacesApi(() => db);
    const res = await api.importCsvStoreRows({
      workspace: { id: 'ws-1', workspaceScopeId: 'principal-uuid-1' },
      csvText: lines.join('\n'),
      fileName: 'pantry<script>.csv',
      importedAt: '2026-12-05T12:00:00.000Z',
    });
    expect(res.insertedCount).toBe(501);
    expect(calls).toHaveLength(2);

    const layoutApi = createStakeholderWorkspacesApi(
      () =>
        fakeDb([
          {
            data: [
              {
                id: 'l1',
                workspace_scope_id: 'np-1',
                room_key: 'home',
                card_key: 'needs-you',
                size_span: '1x1',
                position_index: 0,
                hidden: false,
                config: {},
                updated_at: null,
              },
            ],
            error: null,
          },
        ]).db,
    );
    const out = await layoutApi.saveCardLayouts('np-1', 'home', [
      { cardKey: 'needs-you', sizeSpan: '1x1', positionIndex: 0 },
    ]);
    expect(out[0].sizeSpan).toBe('1x1');
    await expect(
      layoutApi.saveCardLayouts('np-1', 'home', [
        { cardKey: 'x', sizeSpan: '3x3' as unknown as '1x1', positionIndex: 0 },
      ]),
    ).rejects.toMatchObject({ code: 'invalid_input' });
  });
});
