import { describe, expect, it, beforeEach, vi } from 'vitest';

/**
 * grantAuditEvents reads and appends the `grant_audit_events` table under the user
 * session (RLS, org-scoped, append-only). These tests assert the read
 * filter/order shaping (newest-first) and normalization, the signed-out
 * short-circuits, the empty-batch skip, the insert seam, and the error
 * pass-through. No service-role path is exercised.
 */

const state: {
  userId: string | null;
  rows: unknown;
  error: { message: string } | null;
  table: string | null;
  eqCalls: Array<[string, string]>;
  orderCalls: Array<[string, boolean]>;
  inserted: Record<string, unknown>[] | null;
} = {
  userId: 'me',
  rows: [],
  error: null,
  table: null,
  eqCalls: [],
  orderCalls: [],
  inserted: null,
};

vi.mock('../client', () => {
  const builder = {
    select: () => builder,
    eq: (column: string, value: string) => {
      state.eqCalls.push([column, value]);
      return builder;
    },
    order: (column: string, options: { ascending: boolean }) => {
      state.orderCalls.push([column, options.ascending]);
      return builder;
    },
    insert: (values: Record<string, unknown>[]) => {
      state.inserted = values;
      return builder;
    },
    then: (resolve: (value: { data: unknown; error: { message: string } | null }) => unknown) =>
      resolve({ data: state.rows, error: state.error }),
  };
  return {
    api: {
      supabase: {
        auth: {
          getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
        },
        from: (table: string) => {
          state.table = table;
          return builder;
        },
      },
    },
  };
});

import {
  listAuditEventsForApplication,
  listAuditEventsForOrg,
  recordAuditEvent,
  recordAuditEvents,
  type AuditEventInsert,
} from './grantAuditEvents';

beforeEach(() => {
  state.userId = 'me';
  state.rows = [];
  state.error = null;
  state.table = null;
  state.eqCalls = [];
  state.orderCalls = [];
  state.inserted = null;
});

function insertRow(): AuditEventInsert {
  return {
    application_id: 'app1',
    nonprofit_id: 'org1',
    event_type: 'ingestion',
    actor_id: null,
    summary: 'Parsed NOFO and recorded 3 requirement(s).',
    detail: { method: 'nofo_parse', requirement_count: 3 },
  };
}

describe('grantAuditEvents reads', () => {
  it('filters by application and orders newest-first, normalizing rows', async () => {
    state.rows = [
      { id: 'e1', application_id: 'app1', event_type: 'ingestion', summary: 'Parsed NOFO' },
      { id: 'bad', application_id: 'app1' }, // no summary → dropped
    ];
    const res = await listAuditEventsForApplication('app1');
    expect(state.table).toBe('grant_audit_events');
    expect(state.eqCalls).toContainEqual(['application_id', 'app1']);
    expect(state.orderCalls).toContainEqual(['created_at', false]);
    expect(state.orderCalls).toContainEqual(['order_index', false]);
    expect(res.data).toHaveLength(1);
    expect(res.data[0].eventType).toBe('ingestion');
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listAuditEventsForApplication('app1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no application id', async () => {
    const res = await listAuditEventsForApplication('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listAuditEventsForApplication('app1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantAuditEvents org reads', () => {
  it('filters by nonprofit and orders newest-first, normalizing rows', async () => {
    state.rows = [
      { id: 'e1', application_id: 'app1', event_type: 'approval', summary: 'Signed off' },
      { id: 'e2', application_id: 'app2', event_type: 'ingestion', summary: 'Parsed NOFO' },
      { id: 'bad', application_id: 'app3' }, // no summary → dropped
    ];
    const res = await listAuditEventsForOrg('org1');
    expect(state.table).toBe('grant_audit_events');
    expect(state.eqCalls).toContainEqual(['nonprofit_id', 'org1']);
    expect(state.orderCalls).toContainEqual(['created_at', false]);
    expect(state.orderCalls).toContainEqual(['order_index', false]);
    expect(res.data).toHaveLength(2);
    expect(res.data.map((row) => row.applicationId)).toEqual(['app1', 'app2']);
    expect(res.error).toBeNull();
  });

  it('returns empty without querying when signed out', async () => {
    state.userId = null;
    const res = await listAuditEventsForOrg('org1');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('returns empty without querying when no nonprofit id', async () => {
    const res = await listAuditEventsForOrg('');
    expect(res.data).toEqual([]);
    expect(state.table).toBeNull();
  });

  it('passes a read error through', async () => {
    state.error = { message: 'boom' };
    const res = await listAuditEventsForOrg('org1');
    expect(res.error).toEqual({ message: 'boom' });
  });
});

describe('grantAuditEvents recordEvent', () => {
  it('appends one event under the user session', async () => {
    const res = await recordAuditEvent(insertRow());
    expect(state.table).toBe('grant_audit_events');
    expect(state.inserted).toHaveLength(1);
    expect(state.inserted?.[0]).toMatchObject({ event_type: 'ingestion' });
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await recordAuditEvent(insertRow());
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('surfaces the error shape on a failing insert', async () => {
    state.error = { message: 'denied' };
    const res = await recordAuditEvent(insertRow());
    expect(res.error).toEqual({ message: 'denied' });
  });
});

describe('grantAuditEvents recordEvents', () => {
  it('appends a batch under the user session', async () => {
    const res = await recordAuditEvents([insertRow(), insertRow()]);
    expect(state.inserted).toHaveLength(2);
    expect(res.error).toBeNull();
  });

  it('skips the network call on an empty batch', async () => {
    const res = await recordAuditEvents([]);
    expect(state.inserted).toBeNull();
    expect(state.table).toBeNull();
    expect(res.error).toBeNull();
  });

  it('is a no-op when signed out', async () => {
    state.userId = null;
    const res = await recordAuditEvents([insertRow()]);
    expect(state.inserted).toBeNull();
    expect(res.error).toBeNull();
  });
});
