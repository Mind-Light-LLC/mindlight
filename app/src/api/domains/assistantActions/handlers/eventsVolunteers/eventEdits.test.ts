import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil edits to events: public visibility and ticket check-in (area cell PHIL-EDIT-EVENTS-VOLUNTEERS). Proves the handlers write
 * nothing before approval, stay inside the caller's organization, and refuse a
 * stale "from". The fake records every filter and write; rows are synthetic.
 */

type Row = Record<string, unknown>;
interface Op {
  table: string;
  kind: 'select' | 'update' | 'insert';
  values: Row | null;
  eqs: Array<[string, unknown]>;
}

const db: { tables: Record<string, Row[]>; ops: Op[] } = { tables: {}, ops: [] };

function chain(op: Op) {
  const match = () =>
    (db.tables[op.table] ?? []).filter((r) => op.eqs.every(([c, v]) => r[c] === v));
  const result = async () => {
    if (op.kind === 'insert') return { data: { id: 'new-1', ...op.values }, error: null };
    const rows = match();
    if (op.kind === 'update') rows.forEach((r) => Object.assign(r, op.values));
    return { data: rows[0] ?? null, error: null };
  };
  const c = {
    eq(col: string, val: unknown) {
      op.eqs.push([col, val]);
      return c;
    },
    select: () => c,
    maybeSingle: result,
    single: result,
  };
  return c;
}

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      auth: { getUser: async () => ({ data: { user: { id: 'staff-1' } } }) },
      from: (table: string) => {
        const start = (kind: Op['kind'], values: Row | null) => {
          const op: Op = { table, kind, values, eqs: [] };
          db.ops.push(op);
          return chain(op);
        };
        return {
          select: () => start('select', null),
          update: (values: Row) => start('update', values),
          insert: (values: Row) => start('insert', values),
        };
      },
    },
  },
}));

import { eventEditHandlers as h } from './eventEdits';
import { STALE_REFUSAL } from './tenantEdit';

const writes = () => db.ops.filter((o) => o.kind !== 'select');
const approved = (args: Row) => ({ ...args, executeImmediately: true });
const from = (values: Row) => ({ __from: { read: 'ok', values } });

beforeEach(() => {
  db.ops = [];
  db.tables = {
    nonprofit_events: [
      { id: 'ev1', nonprofit_id: 'np-1', is_public: true },
      { id: 'ev2', nonprofit_id: 'np-other', is_public: true },
    ],
    event_tickets: [{ id: 't1', nonprofit_id: 'np-1', check_in_status: 'not_checked_in' }],
  };
});

describe('event edits', () => {
  it('refuse an unapproved run and touch nothing', async () => {
    expect(
      (await h.set_event_public_visibility({ event_id: 'ev1', is_public: false }, 'np-1')).success,
    ).toBe(false);
    expect(
      (await h.event_ticket_check_in({ ticket_id: 't1', checked_in: true }, 'np-1')).success,
    ).toBe(false);
    expect(db.ops).toHaveLength(0);
  });

  it('hide an event, filtering both the read and the write by org', async () => {
    const res = await h.set_event_public_visibility(
      approved({ event_id: 'ev1', is_public: false, ...from({ is_public: true }) }),
      'np-1',
    );
    expect(res.success).toBe(true);
    expect(db.tables.nonprofit_events[0].is_public).toBe(false);
    for (const op of db.ops) expect(op.eqs).toContainEqual(['nonprofit_id', 'np-1']);
  });

  it("never reach another organization's event", async () => {
    const res = await h.set_event_public_visibility(
      approved({ event_id: 'ev2', is_public: false }),
      'np-1',
    );
    expect(res.success).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('ask which way when visibility is not a boolean', async () => {
    const res = await h.set_event_public_visibility(
      approved({ event_id: 'ev1', is_public: 'yes' }),
      'np-1',
    );
    expect(res.success).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('check a ticket in with who and when, and undo it', async () => {
    const on = await h.event_ticket_check_in(
      approved({ ticket_id: 't1', checked_in: true, ...from({ checked_in: 'not_checked_in' }) }),
      'np-1',
    );
    expect(on.success).toBe(true);
    expect(writes()[0].values).toMatchObject({
      check_in_status: 'checked_in',
      checked_in_by: 'staff-1',
    });
    const off = await h.event_ticket_check_in(
      approved({ ticket_id: 't1', checked_in: false }),
      'np-1',
    );
    expect(off.success).toBe(true);
    expect(writes()[1].values).toEqual({
      check_in_status: 'not_checked_in',
      checked_in_at: null,
      checked_in_by: null,
    });
  });

  it('refuse a stale visibility change or a check-in someone already made', async () => {
    db.tables.nonprofit_events[0].is_public = false;
    db.tables.event_tickets[0].check_in_status = 'checked_in';
    const vis = await h.set_event_public_visibility(
      approved({ event_id: 'ev1', is_public: false, ...from({ is_public: true }) }),
      'np-1',
    );
    const tix = await h.event_ticket_check_in(
      approved({ ticket_id: 't1', checked_in: true, ...from({ checked_in: 'not_checked_in' }) }),
      'np-1',
    );
    expect([vis.message, tix.message]).toEqual([STALE_REFUSAL, STALE_REFUSAL]);
    expect(writes()).toHaveLength(0);
  });
});
