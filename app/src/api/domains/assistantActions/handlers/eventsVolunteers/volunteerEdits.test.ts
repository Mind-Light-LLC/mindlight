import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil edit to volunteer attendance (area cell PHIL-EDIT-EVENTS-VOLUNTEERS). Proves the handlers write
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

import { volunteerEditHandlers as h } from './volunteerEdits';
import { STALE_REFUSAL } from './tenantEdit';

const writes = () => db.ops.filter((o) => o.kind !== 'select');
const approved = (args: Row) => ({ ...args, executeImmediately: true });
const from = (values: Row) => ({ __from: { read: 'ok', values } });

beforeEach(() => {
  db.ops = [];
  db.tables = {
    volunteer_signups: [
      { id: 's1', nonprofit_id: 'np-1', status: 'committed' },
      { id: 's2', nonprofit_id: 'np-1', status: 'withdrawn' },
      { id: 's3', nonprofit_id: 'np-other', status: 'committed' },
    ],
  };
});

describe('volunteer attendance', () => {
  it('refuses an unapproved run and touches nothing', async () => {
    expect(
      (await h.volunteer_attendance_set({ signup_id: 's1', status: 'attended' }, 'np-1')).success,
    ).toBe(false);
    expect(db.ops).toHaveLength(0);
  });

  it('marks a volunteer attended inside the caller org', async () => {
    const res = await h.volunteer_attendance_set(
      approved({ signup_id: 's1', status: 'attended' }),
      'np-1',
    );
    expect(res.success).toBe(true);
    expect(db.tables.volunteer_signups[0].status).toBe('attended');
    for (const op of db.ops) expect(op.eqs).toContainEqual(['nonprofit_id', 'np-1']);
  });

  it('leaves a withdrawn signup, another org, and an unknown status alone', async () => {
    expect(
      (await h.volunteer_attendance_set(approved({ signup_id: 's2', status: 'attended' }), 'np-1'))
        .success,
    ).toBe(false);
    expect(
      (await h.volunteer_attendance_set(approved({ signup_id: 's3', status: 'attended' }), 'np-1'))
        .success,
    ).toBe(false);
    expect(
      (await h.volunteer_attendance_set(approved({ signup_id: 's1', status: 'withdrawn' }), 'np-1'))
        .success,
    ).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('refuses an attendance change when the signup moved', async () => {
    db.tables.volunteer_signups[0].status = 'no_show';
    const res = await h.volunteer_attendance_set(
      approved({ signup_id: 's1', status: 'attended', ...from({ status: 'committed' }) }),
      'np-1',
    );
    expect(res.message).toBe(STALE_REFUSAL);
    expect(writes()).toHaveLength(0);
  });
});
