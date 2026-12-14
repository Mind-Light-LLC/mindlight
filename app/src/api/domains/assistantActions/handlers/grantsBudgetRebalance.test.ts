import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil's grant budget fix, client half (cell T9). The Edge only stages
 * `grant_budget_rebalance`; this handler runs after approval and must move
 * integer cents between two lines of ONE budget with the total unchanged, and
 * refuse, writing nothing, on a stale line, a cross-grant pair, an amount larger
 * than its line, or a run outside the approved path.
 */

type Row = Record<string, unknown>;
interface Op {
  table: string;
  kind: 'select' | 'update';
  values?: Row;
  eqs: Array<[string, unknown]>;
}

const db = vi.hoisted(() => ({
  tables: {} as Record<string, Row[]>,
  ops: [] as Op[],
  userId: 'user-approver' as string | null,
  /** Simulates a teammate saving the budget between the read and the write. */
  savedMeanwhile: false,
}));

vi.mock('../../../client', () => ({
  default: {
    supabase: {
      auth: { getUser: async () => ({ data: { user: db.userId ? { id: db.userId } : null } }) },
      from(table: string) {
        const op: Op = { table, kind: 'select', eqs: [] };
        db.ops.push(op);
        const query = {
          select: () => query,
          limit: () => query,
          maybeSingle: () => query,
          is: () => query,
          update(values: Row) {
            op.kind = 'update';
            op.values = values;
            return query;
          },
          eq(column: string, value: unknown) {
            op.eqs.push([column, value]);
            return query;
          },
          then<T>(resolve: (r: { data: Row[]; error: null }) => T) {
            if (op.kind === 'update' && db.savedMeanwhile) {
              return Promise.resolve(resolve({ data: [], error: null }));
            }
            const rows = (db.tables[table] ?? []).filter((r) =>
              op.eqs.every(([c, v]) => r[c] === v),
            );
            return Promise.resolve(resolve({ data: rows, error: null }));
          },
        };
        return query;
      },
    },
  },
}));

import { grantBudgetHandlers, rebalanceBudget } from './grantsBudgetRebalance';
import { STALE_REFUSAL } from './grantsEditStale';

const ORG = 'np-1';
const HARTWELL = 'table-hartwell';
const OTHER_GRANT = 'table-ford';
const SAME_GRANT_OTHER_TABLE = 'table-hartwell-match';
const SAVED_AT = '2026-12-09T17:00:00.000000+00:00';

const line = (id: string, category: string, cents: number) => ({
  id: { raw: id },
  category: { raw: category },
  amount_cents: { raw: String(cents) },
  notes: { raw: '' },
});

function budget(id: string, applicationId: string, rows: Row[]): Row {
  return {
    id,
    application_id: applicationId,
    nonprofit_id: ORG,
    rows,
    updated_at: SAVED_AT,
    deleted_at: null,
  };
}

const HARTWELL_ROWS = [
  line('l-staff', 'Program staff', 4_000_000),
  line('l-indirect', 'Indirect costs', 1_200_000),
  line('l-supplies', 'Program supplies', 300_000),
];

/** The move Phil staged after the review: $1,200 from indirect to supplies. */
const STAGED: Row = {
  from_budget_id: HARTWELL,
  from_line_id: 'l-indirect',
  to_budget_id: HARTWELL,
  to_line_id: 'l-supplies',
  amount_cents: 120_000,
  from_cents_now: 1_200_000,
  to_cents_now: 300_000,
};

const approved = (payload: Row) => rebalanceBudget({ ...payload, executeImmediately: true }, ORG);
const writes = () => db.ops.filter((op) => op.kind === 'update');
const cents = (rows: unknown, id: string) => {
  const hit = (rows as Row[]).find((r) => (r.id as { raw: string }).raw === id);
  return Number((hit?.amount_cents as { raw: string }).raw);
};
const sum = (rows: unknown) =>
  (rows as Row[]).reduce((t, r) => t + Number((r.amount_cents as { raw: string }).raw), 0);

beforeEach(() => {
  db.ops = [];
  db.userId = 'user-approver';
  db.savedMeanwhile = false;
  db.tables = {
    grant_data_tables: [
      budget(HARTWELL, 'app-hartwell', HARTWELL_ROWS),
      budget(OTHER_GRANT, 'app-ford', [line('f-travel', 'Travel', 500_000)]),
      budget(SAME_GRANT_OTHER_TABLE, 'app-hartwell', [line('m-match', 'Match', 100_000)]),
      { ...budget('table-elsewhere', 'app-x', HARTWELL_ROWS), nonprofit_id: 'np-other' },
    ],
  };
});

describe('grant_budget_rebalance', () => {
  it('is registered under its tool name', () => {
    expect(grantBudgetHandlers.grant_budget_rebalance).toBe(rebalanceBudget);
  });

  it('moves the cents between the two lines and keeps the total', async () => {
    const result = await approved(STAGED);
    expect(result.success).toBe(true);
    const [write] = writes();
    expect(write.table).toBe('grant_data_tables');
    expect(write.values?.updated_by).toBe('user-approver');
    const rows = write.values?.rows;
    expect(cents(rows, 'l-indirect')).toBe(1_080_000);
    expect(cents(rows, 'l-supplies')).toBe(420_000);
    expect(cents(rows, 'l-staff')).toBe(4_000_000);
    expect(sum(rows)).toBe(sum(HARTWELL_ROWS));
    expect(result.data).toMatchObject({
      totalCents: 5_500_000,
      from: { lineId: 'l-indirect', beforeCents: 1_200_000, afterCents: 1_080_000 },
      to: { lineId: 'l-supplies', beforeCents: 300_000, afterCents: 420_000 },
    });
    expect(result.message).toContain('$1,200');
    expect(result.message).toContain('$55,000');
  });

  it('writes only in the caller org and only over the budget it read', async () => {
    await approved(STAGED);
    expect(writes()[0].eqs).toEqual([
      ['id', HARTWELL],
      ['nonprofit_id', ORG],
      ['updated_at', SAVED_AT],
    ]);
    const other = await approved({ ...STAGED, from_budget_id: 'table-elsewhere' });
    expect(other.success).toBe(false);
    expect(writes()).toHaveLength(1);
  });

  it('only stages: without the approved path it refuses and reads nothing', async () => {
    const result = await rebalanceBudget({ ...STAGED }, ORG);
    expect(result.success).toBe(false);
    expect(result.message).toContain('approved request');
    expect(db.ops).toHaveLength(0);
    const forged = await rebalanceBudget({ ...STAGED, executeImmediately: 'true' }, ORG);
    expect(forged.success).toBe(false);
    expect(db.ops).toHaveLength(0);
  });

  it('refuses a stale from line and writes nothing', async () => {
    const result = await approved({ ...STAGED, from_cents_now: 1_000_000 });
    expect(result).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(writes()).toHaveLength(0);
  });

  it('refuses a stale to line and writes nothing', async () => {
    const result = await approved({ ...STAGED, to_cents_now: 250_000 });
    expect(result).toMatchObject({ success: false, message: STALE_REFUSAL });
    expect(writes()).toHaveLength(0);
  });

  it('refuses as stale when the budget was saved between the read and the write', async () => {
    db.savedMeanwhile = true;
    const result = await approved(STAGED);
    expect(result).toMatchObject({ success: false, message: STALE_REFUSAL });
  });

  it('refuses lines from two different grants', async () => {
    const result = await approved({ ...STAGED, to_budget_id: OTHER_GRANT, to_line_id: 'f-travel' });
    expect(result.success).toBe(false);
    expect(result.message).toContain('two different grants');
    expect(writes()).toHaveLength(0);
  });

  it('refuses two budget tables of the same grant', async () => {
    const result = await approved({
      ...STAGED,
      to_budget_id: SAME_GRANT_OTHER_TABLE,
      to_line_id: 'm-match',
    });
    expect(result.success).toBe(false);
    expect(result.message).toContain('two different budget tables');
    expect(writes()).toHaveLength(0);
  });

  it('refuses an amount larger than the from line', async () => {
    const result = await approved({ ...STAGED, amount_cents: 1_200_001 });
    expect(result.success).toBe(false);
    expect(result.message).toContain('more than Indirect costs holds');
    expect(writes()).toHaveLength(0);
  });

  it('allows moving the whole line, leaving it at zero', async () => {
    const result = await approved({ ...STAGED, amount_cents: 1_200_000 });
    expect(result.success).toBe(true);
    expect(cents(writes()[0].values?.rows, 'l-indirect')).toBe(0);
  });

  it.each([
    ['a fractional amount', { amount_cents: 1200.5 }],
    ['a zero amount', { amount_cents: 0 }],
    ['a negative amount', { amount_cents: -100 }],
    ['an amount as text', { amount_cents: '120000' }],
    ['a missing line', { to_line_id: '' }],
    ['the same line twice', { to_line_id: 'l-indirect', to_cents_now: 1_200_000 }],
    ['a missing read amount', { from_cents_now: undefined }],
  ])('refuses %s and writes nothing', async (_label, patch) => {
    const result = await approved({ ...STAGED, ...patch });
    expect(result.success).toBe(false);
    expect(result.message).toContain('Nothing changed.');
    expect(writes()).toHaveLength(0);
  });

  it('refuses a line it cannot find, or a budget with lines not in whole cents', async () => {
    const missing = await approved({ ...STAGED, to_line_id: 'l-nope' });
    expect(missing.message).toContain('could not find both lines');
    db.tables.grant_data_tables[0].rows = [
      ...HARTWELL_ROWS,
      { id: { raw: 'l-typed' }, amount_cents: { raw: '$1,200.50' } },
    ];
    const typed = await approved(STAGED);
    expect(typed.message).toContain('whole cents');
    expect(writes()).toHaveLength(0);
  });

  it('refuses when it cannot confirm the approver', async () => {
    db.userId = null;
    const result = await approved(STAGED);
    expect(result.success).toBe(false);
    expect(writes()).toHaveLength(0);
  });
});
