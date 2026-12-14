import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The three-table read and the three-statement write, against a client mock
 * that records every builder call. What matters is the order of the writes
 * (seats before the assignments that point at them, routes last), the conflict
 * keys the upserts declare (the live unique constraints), and that the first
 * refused statement stops the rest.
 */
const calls: { table: string; op: string; args: unknown[] }[] = [];
let refuse: { table: string; op: string } | null = null;

function builder(table: string) {
  let lastOp = '';
  const chain: Record<string, unknown> = {};
  const record = (op: string, ...args: unknown[]) => {
    calls.push({ table, op, args });
    return chain;
  };
  const outcome = () =>
    refuse && refuse.table === table && refuse.op === lastOp
      ? {
          data: null,
          error: { code: '42501', message: 'new row violates row-level security policy' },
        }
      : { data: [], error: null };
  Object.assign(chain, {
    select: (...a: unknown[]) => {
      lastOp = 'select';
      return record('select', ...a);
    },
    eq: (...a: unknown[]) => record('eq', ...a),
    is: (...a: unknown[]) => record('is', ...a),
    order: (...a: unknown[]) => record('order', ...a),
    upsert: (...a: unknown[]) => {
      lastOp = 'upsert';
      return record('upsert', ...a);
    },
    insert: (...a: unknown[]) => {
      lastOp = 'insert';
      return record('insert', ...a);
    },
    delete: (...a: unknown[]) => {
      lastOp = 'delete';
      return record('delete', ...a);
    },
    then: (resolve: (v: unknown) => void) => resolve(outcome()),
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: {
    query: async (table: string, build: (q: unknown) => unknown) => {
      const q = builder(table);
      await build(q);
      return { data: [{ table }], error: null };
    },
    supabase: { from: (table: string) => builder(table) },
  },
}));

const { capabilityRoutesApi } = await import('./capabilityRoutes');

const seat = {
  id: 'org-1:member-m-1',
  nonprofit_id: 'org-1',
  canvas_node_id: 'member-m-1',
  title: 'Operations',
  function_key: null,
  seniority_level: 'staff',
  seat_status: 'filled' as const,
  decision_scope: [],
  capability_keys: [],
  backup_position_id: null,
  approver_position_id: null,
  visual_metadata: {},
  source: { source: 'routing_tab' },
};
const assignment = {
  nonprofit_id: 'org-1',
  position_id: seat.id,
  team_member_id: 'm-1',
  profile_id: 'u-1',
  is_primary: true,
  status: 'active' as const,
  metadata: { source: 'routing_tab' },
};
const route = {
  nonprofit_id: 'org-1',
  capability_key: 'grants.submission',
  owner_position_id: seat.id,
  approver_position_id: null,
  escalation_position_id: null,
  backup_position_id: null,
  status: 'active' as const,
  metadata: { source: 'routing_tab', requires_approval: true, window_hours: 48 },
};

beforeEach(() => {
  calls.length = 0;
  refuse = null;
});

describe('capabilityRoutesApi.load', () => {
  it('reads the three tables scoped to the org, active assignments only', async () => {
    const res = await capabilityRoutesApi.load('org-1');
    expect(res.error).toBeNull();
    expect(res.data?.positions).toEqual([{ table: 'org_positions' }]);
    expect(res.data?.assignments).toEqual([{ table: 'org_position_assignments' }]);
    expect(res.data?.routes).toEqual([{ table: 'org_capability_routes' }]);
    const scoped = calls.filter((c) => c.op === 'eq' && c.args[0] === 'nonprofit_id');
    expect(scoped.map((c) => c.table).sort()).toEqual([
      'org_capability_routes',
      'org_position_assignments',
      'org_positions',
    ]);
    expect(calls).toContainEqual({
      table: 'org_position_assignments',
      op: 'is',
      args: ['ended_at', null],
    });
    expect(calls).toContainEqual({
      table: 'org_capability_routes',
      op: 'eq',
      args: ['status', 'active'],
    });
  });
});

describe('capabilityRoutesApi.save', () => {
  it('writes seats, then replaces assignments, then upserts routes on the live unique keys', async () => {
    const res = await capabilityRoutesApi.save({
      nonprofitId: 'org-1',
      positions: [seat],
      assignments: [assignment],
      routes: [route],
    });
    expect(res.error).toBeNull();
    const writes = calls.filter((c) => ['upsert', 'insert', 'delete'].includes(c.op));
    expect(writes.map((c) => `${c.table}:${c.op}`)).toEqual([
      'org_positions:upsert',
      'org_position_assignments:delete',
      'org_position_assignments:insert',
      'org_capability_routes:upsert',
    ]);
    expect(writes[0].args).toEqual([[seat], { onConflict: 'id' }]);
    expect(writes[3].args).toEqual([[route], { onConflict: 'nonprofit_id,capability_key' }]);
    expect(calls).toContainEqual({
      table: 'org_position_assignments',
      op: 'eq',
      args: ['nonprofit_id', 'org-1'],
    });
  });

  it('stops at the first refused statement and hands back an Error with the code', async () => {
    refuse = { table: 'org_positions', op: 'upsert' };
    const res = await capabilityRoutesApi.save({
      nonprofitId: 'org-1',
      positions: [seat],
      assignments: [assignment],
      routes: [route],
    });
    expect(res.data).toBeNull();
    expect(res.error).toBeInstanceOf(Error);
    expect((res.error as Error & { code?: string }).code).toBe('42501');
    expect(calls.some((c) => c.table === 'org_position_assignments')).toBe(false);
  });
});
