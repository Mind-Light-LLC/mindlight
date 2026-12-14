import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The shared approved-edit runner for Events and volunteers. Pins the approval
 * gate, the stale rule (which must say exactly what the Edge stale check says),
 * and every failure path: missing id, row not in the org, zero rows written,
 * empty patch, a refusal from the patch, and a throwing client.
 */

type Row = Record<string, unknown>;
const state: {
  readRow: Row | null;
  writtenRow: Row | null;
  throws: boolean;
  updates: Row[];
} = { readRow: null, writtenRow: null, throws: false, updates: [] };

vi.mock('@api/client', () => {
  const chain = (kind: 'select' | 'update') => {
    const c = {
      eq: () => c,
      select: () => c,
      maybeSingle: async () => ({
        data: kind === 'select' ? state.readRow : state.writtenRow,
        error: null,
      }),
      single: async () => ({ data: null, error: null }),
    };
    return c;
  };
  return {
    default: {
      supabase: {
        from: () => {
          if (state.throws) throw new Error('offline');
          return {
            select: () => chain('select'),
            update: (values: Row) => {
              state.updates.push(values);
              return chain('update');
            },
            insert: () => chain('update'),
          };
        },
      },
    },
  };
});

import { NOT_APPROVED, STALE_REFUSAL, runTenantEdit, stagedFrom, staleRefusal } from './tenantEdit';
import type { TenantEditSpec } from './tenantEdit';

const spec: TenantEditSpec = {
  table: 'nonprofit_events',
  idKey: 'event_id',
  columns: { is_public: 'is_public' },
  noun: 'event',
  patch: (p) => ({ is_public: p.is_public }),
  done: () => 'done',
};
const run = (payload: Row, s: TenantEditSpec = spec) => runTenantEdit(s, payload, 'np-1');
const approved = (args: Row) => ({ event_id: 'ev1', ...args, executeImmediately: true });
const wasPublic = { __from: { read: 'ok', values: { is_public: true } } };

beforeEach(() => {
  state.readRow = { is_public: true };
  state.writtenRow = { id: 'ev1' };
  state.throws = false;
  state.updates = [];
});

describe('stale rule', () => {
  it('matches the Edge refusal wording', () => {
    expect(STALE_REFUSAL).toBe(
      'This changed since Phil proposed it. Ask again to see the current value.',
    );
  });

  it('ignores a missing, failed or malformed from', () => {
    expect(stagedFrom({})).toBeNull();
    expect(stagedFrom({ __from: { read: 'failed' } })).toBeNull();
    expect(stagedFrom({ __from: [1] })).toBeNull();
    expect(stagedFrom({ __from: { read: 'ok', values: { a: { nested: 1 } } } })).toBeNull();
    expect(staleRefusal({ __from: { read: 'failed' } }, { a: 1 })).toBeNull();
  });

  it('fails closed on a key the live row lacks', () => {
    expect(staleRefusal({ __from: { read: 'ok', values: { a: 1 } } }, {})).toBe(STALE_REFUSAL);
  });
});

describe('runTenantEdit', () => {
  it('refuses an unapproved run without touching the client', async () => {
    state.throws = true;
    expect(await run({ event_id: 'ev1', is_public: false })).toEqual(NOT_APPROVED);
  });

  it('asks which record when the id is missing', async () => {
    const res = await run({ is_public: false, executeImmediately: true });
    expect(res.message).toMatch(/which event/);
  });

  it('refuses a row outside the caller org', async () => {
    state.readRow = null;
    const res = await run(approved({ is_public: false }));
    expect(res.message).toMatch(/could not find that event/);
    expect(state.updates).toHaveLength(0);
  });

  it('refuses a stale approval before writing', async () => {
    state.readRow = { is_public: false };
    const res = await run(approved({ is_public: false, ...wasPublic }));
    expect(res.message).toBe(STALE_REFUSAL);
    expect(state.updates).toHaveLength(0);
  });

  it('reports zero rows written as a refusal, not a success', async () => {
    state.writtenRow = null;
    const res = await run(approved({ is_public: false }));
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/permission/);
  });

  it('passes a patch refusal through and writes nothing', async () => {
    const res = await run(approved({}), { ...spec, patch: () => 'Say which way.' });
    expect(res.message).toBe('Say which way.');
    expect(state.updates).toHaveLength(0);
  });

  it('refuses an empty patch', async () => {
    const res = await run(approved({}), { ...spec, patch: () => ({}) });
    expect(res.message).toMatch(/nothing to change/);
  });

  it('never throws when the client does', async () => {
    state.throws = true;
    const res = await run(approved({ is_public: false }));
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/Nothing was changed/);
  });

  it('writes the patch and reports success', async () => {
    const res = await run(approved({ is_public: false, ...wasPublic }));
    expect(res).toMatchObject({ success: true, message: 'done' });
    expect(state.updates).toEqual([{ is_public: false }]);
  });
});
