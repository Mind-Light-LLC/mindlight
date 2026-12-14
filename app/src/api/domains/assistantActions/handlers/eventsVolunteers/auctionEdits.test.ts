import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil edits to the auction catalog: add, edit and archive a lot (area cell PHIL-EDIT-EVENTS-VOLUNTEERS). Proves the handlers write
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

import { auctionEditHandlers as h } from './auctionEdits';
import { STALE_REFUSAL } from './tenantEdit';

const writes = () => db.ops.filter((o) => o.kind !== 'select');
const approved = (args: Row) => ({ ...args, executeImmediately: true });
const from = (values: Row) => ({ __from: { read: 'ok', values } });

beforeEach(() => {
  db.ops = [];
  db.tables = {
    nonprofit_events: [{ id: 'ev1', nonprofit_id: 'np-1' }],
    event_auction_items: [
      {
        id: 'a1',
        nonprofit_id: 'np-1',
        title: 'Cabin stay',
        status: 'Draft',
        starting_bid: 100,
        fair_market_value: 800,
        donor_name: 'Tom',
        deleted_at: null,
      },
      {
        id: 'a2',
        nonprofit_id: 'np-1',
        title: 'Jersey',
        status: 'Sold',
        starting_bid: 50,
        fair_market_value: 90,
        donor_name: '',
        deleted_at: null,
      },
    ],
  };
});

describe('auction edits', () => {
  it('refuse an unapproved run and touch nothing', async () => {
    expect((await h.auction_item_add({ title: 'Wine basket' }, 'np-1')).success).toBe(false);
    expect(
      (await h.auction_item_update({ item_id: 'a1', starting_bid: 300 }, 'np-1')).success,
    ).toBe(false);
    expect((await h.auction_item_archive({ item_id: 'a1', archived: true }, 'np-1')).success).toBe(
      false,
    );
    expect(db.ops).toHaveLength(0);
  });

  it('add a Draft lot under the caller org only', async () => {
    const res = await h.auction_item_add(
      approved({ title: 'Wine basket', starting_bid: 50, nonprofit_id: 'np-other' }),
      'np-1',
    );
    expect(res.success).toBe(true);
    expect(writes()[0].values).toMatchObject({
      nonprofit_id: 'np-1',
      title: 'Wine basket',
      status: 'Draft',
      starting_bid: 50,
      current_bid: 50,
    });
  });

  it('refuse a lot with no name, a negative amount, or an event from another org', async () => {
    expect((await h.auction_item_add(approved({ title: ' ' }), 'np-1')).success).toBe(false);
    expect(
      (await h.auction_item_add(approved({ title: 'X', starting_bid: -1 }), 'np-1')).success,
    ).toBe(false);
    expect(
      (await h.auction_item_add(approved({ title: 'X', event_id: 'ev-other' }), 'np-1')).success,
    ).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('edit only the fields asked for', async () => {
    const res = await h.auction_item_update(
      approved({
        item_id: 'a1',
        starting_bid: 300,
        status: 'Active',
        ...from({ starting_bid: 100 }),
      }),
      'np-1',
    );
    expect(res.success).toBe(true);
    expect(writes()[0].values).toEqual({ starting_bid: 300, status: 'Active' });
  });

  it('refuse to relist a sold lot or edit an archived one', async () => {
    expect(
      (await h.auction_item_update(approved({ item_id: 'a2', status: 'Draft' }), 'np-1')).success,
    ).toBe(false);
    db.tables.event_auction_items[0].deleted_at = '2026-11-25T00:00:00Z';
    expect(
      (await h.auction_item_update(approved({ item_id: 'a1', starting_bid: 300 }), 'np-1')).success,
    ).toBe(false);
    expect(writes()).toHaveLength(0);
  });

  it('archive a lot by deleted_at, never a delete, and only once', async () => {
    const res = await h.auction_item_archive(
      approved({ item_id: 'a1', archived: true, ...from({ archived: null }) }),
      'np-1',
    );
    expect(res.success).toBe(true);
    expect(writes()).toHaveLength(1);
    expect(typeof db.tables.event_auction_items[0].deleted_at).toBe('string');
    expect(
      (await h.auction_item_archive(approved({ item_id: 'a1', archived: true }), 'np-1')).success,
    ).toBe(false);
  });

  it('refuse a lot edit when any field Phil showed has changed', async () => {
    db.tables.event_auction_items[0].title = 'Cabin weekend';
    const res = await h.auction_item_update(
      approved({
        item_id: 'a1',
        starting_bid: 300,
        ...from({ title: 'Cabin stay', starting_bid: 100 }),
      }),
      'np-1',
    );
    expect(res.message).toBe(STALE_REFUSAL);
    expect(writes()).toHaveLength(0);
  });
});
