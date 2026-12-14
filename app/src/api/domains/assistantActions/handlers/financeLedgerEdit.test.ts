import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  STALE_REFUSAL,
  buildPatch,
  financeLedgerEditHandlers,
  isBookOfRecord,
} from './financeLedgerEdit';
import { financialHandlers } from './financials';

type Row = Record<string, unknown>;

const state: { rows: Row[]; filters: Array<[string, unknown]> } = { rows: [], filters: [] };

const queryMock = vi.fn(async (_table: string, build: (q: unknown) => unknown) => {
  const chain = {
    select: () => chain,
    eq: (col: string, value: unknown) => {
      state.filters.push([col, value]);
      return chain;
    },
    limit: () => chain,
  };
  build(chain);
  return { data: state.rows, error: null };
});
const updateWhereMock = vi.fn(
  async (_table: string, _filters: Row, patch: Row): Promise<{ error: Error | null }> => {
    state.rows = state.rows.map((r) => ({ ...r, ...patch }));
    return { error: null };
  },
);

vi.mock('@api/client', () => ({
  default: {
    query: (table: string, build: (q: unknown) => unknown) => queryMock(table, build),
    updateWhere: (table: string, filters: Row, patch: Row) =>
      updateWhereMock(table, filters, patch),
  },
}));

const NP = 'np-1';
const TX = '11111111-2222-3333-4444-555555555555';
const handler = financeLedgerEditHandlers.transaction_update;

function manualRow(overrides: Row = {}): Row {
  return {
    id: TX,
    source: 'manual',
    category: 'Supplies',
    fund_type: 'unrestricted',
    memo: null,
    amount: 120,
    transaction_date: '2026-11-03',
    vendor_name: 'Staples',
    description: 'Paper',
    ...overrides,
  };
}

function fromOf(row: Row): Row {
  const { id: _id, source: _source, ...values } = row;
  return { read: 'ok', values };
}

beforeEach(() => {
  vi.clearAllMocks();
  state.rows = [manualRow()];
  state.filters = [];
});

describe('transaction_update handler', () => {
  it('runs through the lazily loaded finance handler the approval path calls', async () => {
    const out = await financialHandlers.transaction_update({ transaction_id: TX, memo: 'x' }, NP);
    expect(out.success).toBe(true);
    expect(updateWhereMock).toHaveBeenCalledTimes(1);
  });

  it('writes the approved change scoped to the org and reads it back', async () => {
    const out = await handler(
      { transaction_id: TX, memo: 'Office chairs', __from: fromOf(manualRow()) },
      NP,
    );
    expect(out.success).toBe(true);
    expect(state.filters).toContainEqual(['nonprofit_id', NP]);
    const [table, filters, patch] = updateWhereMock.mock.calls[0];
    expect(table).toBe('financial_transactions');
    expect(filters).toEqual({ id: TX, nonprofit_id: NP });
    expect(patch).toMatchObject({ memo: 'Office chairs' });
    expect(Object.keys(patch).sort()).toEqual(['memo', 'updated_at']);
    expect(out.message).toContain('memo');
  });

  it('refuses a stale from value and writes nothing', async () => {
    const staged = fromOf(manualRow({ memo: 'Old memo Phil saw' }));
    const out = await handler({ transaction_id: TX, memo: 'New', __from: staged }, NP);
    expect(out.success).toBe(false);
    expect(out.message).toBe(STALE_REFUSAL);
    expect(updateWhereMock).not.toHaveBeenCalled();
  });

  it('compares a numeric amount by value when the column returns a string', async () => {
    state.rows = [manualRow({ amount: '120.00' })];
    const out = await handler(
      { transaction_id: TX, amount: 140, __from: fromOf(manualRow({ amount: 120 })) },
      NP,
    );
    expect(out.success).toBe(true);
    expect(updateWhereMock.mock.calls[0][2]).toMatchObject({ amount: 140 });
  });

  it('treats another org row as missing and writes nothing', async () => {
    state.rows = [];
    const out = await handler({ transaction_id: TX, memo: 'x' }, 'np-other');
    expect(out.success).toBe(false);
    expect(out.message).toContain('not found in this workspace');
    expect(updateWhereMock).not.toHaveBeenCalled();
  });

  it('keeps source facts read-only on a QuickBooks row but allows attribution', async () => {
    state.rows = [manualRow({ source: 'quickbooks' })];
    const refused = await handler({ transaction_id: TX, amount: 99 }, NP);
    expect(refused.success).toBe(false);
    expect(refused.message).toContain('changed at the source');
    expect(updateWhereMock).not.toHaveBeenCalled();

    const ok = await handler({ transaction_id: TX, fund_type: 'temporarily_restricted' }, NP);
    expect(ok.success).toBe(true);
    expect(updateWhereMock).toHaveBeenCalledTimes(1);
  });

  it('reports a database refusal (a closed period) without claiming success', async () => {
    updateWhereMock.mockResolvedValueOnce({ error: new Error('period is closed') });
    const out = await handler({ transaction_id: TX, memo: 'x' }, NP);
    expect(out.success).toBe(false);
    expect(out.message).toContain('period is closed');
  });
});

describe('buildPatch', () => {
  it('ignores the staged __from and unknown keys', () => {
    expect(buildPatch({ memo: 'a', __from: { read: 'failed' }, program_id: 'p' })).toEqual({
      memo: 'a',
    });
  });

  it('refuses bad values in plain words', () => {
    expect(buildPatch({ amount: 'lots' })).toBe('The amount must be a number.');
    expect(buildPatch({ transaction_date: '11/03/2026' })).toContain('YYYY-MM-DD');
    expect(buildPatch({ fund_type: 'restricted' })).toContain('The fund must be');
    expect(buildPatch({ category: '  ' })).toBe('The category cannot be blank.');
    expect(buildPatch({})).toContain('Nothing to change');
  });

  it('clears a text field when given blank text', () => {
    expect(buildPatch({ memo: '   ' })).toEqual({ memo: null });
  });
});

describe('financial_goal_cancel handler', () => {
  const cancel = financeLedgerEditHandlers.financial_goal_cancel;
  const GOAL = 'g1';
  const goalRow = (status: string): Row => ({ id: GOAL, name: 'New van', status });

  it('runs through the lazily loaded finance handler the approval path calls', async () => {
    state.rows = [goalRow('active')];
    const out = await financialHandlers.financial_goal_cancel(
      { goal_id: GOAL, status: 'cancelled' },
      NP,
    );
    expect(out.success).toBe(true);
  });

  it('archives the goal scoped to the org and reads it back', async () => {
    state.rows = [goalRow('active')];
    const out = await cancel(
      { goal_id: GOAL, status: 'cancelled', __from: { read: 'ok', values: { status: 'active' } } },
      NP,
    );
    expect(out.success).toBe(true);
    expect(state.filters).toContainEqual(['nonprofit_id', NP]);
    const [table, filters, patch] = updateWhereMock.mock.calls[0];
    expect(table).toBe('nonprofit_goals');
    expect(filters).toEqual({ id: GOAL, nonprofit_id: NP });
    expect(patch).toMatchObject({ status: 'cancelled' });
    expect(out.message).toContain('stays on record');
  });

  it('refuses a stale from value and writes nothing', async () => {
    state.rows = [goalRow('completed')];
    const out = await cancel(
      { goal_id: GOAL, status: 'cancelled', __from: { read: 'ok', values: { status: 'active' } } },
      NP,
    );
    expect(out.message).toBe(STALE_REFUSAL);
    expect(updateWhereMock).not.toHaveBeenCalled();
  });

  it('never writes another status, another org or an already cancelled goal', async () => {
    state.rows = [goalRow('active')];
    expect((await cancel({ goal_id: GOAL, status: 'completed' }, NP)).success).toBe(false);
    state.rows = [];
    expect((await cancel({ goal_id: GOAL, status: 'cancelled' }, 'np-other')).success).toBe(false);
    state.rows = [goalRow('cancelled')];
    const again = await cancel({ goal_id: GOAL, status: 'cancelled' }, NP);
    expect(again.message).toContain('already cancelled');
    expect(updateWhereMock).not.toHaveBeenCalled();
  });
});

/**
 * The Spending editor's rule (`isManualEntry` in
 * src/features/financials/utils/expenseEditModel.ts, not exported from the
 * feature barrel), written out case by case so a change to either side is seen.
 */
describe('isBookOfRecord follows the Spending editor rule', () => {
  const cases: Array<[unknown, boolean]> = [
    [null, true],
    [undefined, true],
    ['', true],
    ['manual', true],
    ['MANUAL', true],
    ['csv', true],
    ['plaid', false],
    ['quickbooks', false],
    ['QB', false],
    ['quickbooks_online', false],
    ['seed', false],
  ];
  it.each(cases)('source %s is book of record: %s', (source, expected) => {
    expect(isBookOfRecord(source)).toBe(expected);
  });
});
