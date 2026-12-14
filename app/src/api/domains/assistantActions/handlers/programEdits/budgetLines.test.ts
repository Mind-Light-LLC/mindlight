import { beforeEach, describe, expect, it, vi } from 'vitest';
import api from '@api/client';
import { addBudgetLine, plannedAmount, updateBudgetLine } from './budgetLines';
import { APPROVAL_REQUIRED, STALE_REFUSAL } from './shared';

vi.mock('@api/client', () => ({
  default: { query: vi.fn(), create: vi.fn(), updateWhere: vi.fn() },
}));

const NP = 'np-1';
const PROGRAM = { id: 'p1', nonprofit_id: NP, name: 'Tutoring' };
const ACTIVE_BUDGET = { id: 'b1', nonprofit_id: NP, status: 'active' };
const APPROVED = { executeImmediately: true };
const fromOk = (values: Record<string, unknown>) => ({ __from: { read: 'ok', values } });
const lineRow = () => ({
  id: 'l1',
  nonprofit_id: NP,
  budget_id: 'b1',
  program_id: 'p1',
  planned_amount: 12000,
});

interface QueryBuilder {
  select: () => QueryBuilder;
  eq: (c: string, v: string) => QueryBuilder;
  limit: () => QueryBuilder;
}

/** Route `api.query(table, build)` to rows per table, recording every eq filter. */
function routeQueries(tables: Record<string, Array<Record<string, unknown>>>) {
  const filters: Array<Array<[string, string]>> = [];
  const impl = async (table: string, build: (q: QueryBuilder) => QueryBuilder) => {
    const eqs: Array<[string, string]> = [];
    const q: QueryBuilder = {
      select: () => q,
      eq: (c, v) => {
        eqs.push([c, v]);
        return q;
      },
      limit: () => q,
    };
    build(q);
    filters.push(eqs);
    const rows = (tables[table] ?? []).filter((r) => eqs.every(([c, v]) => r[c] === v));
    return { data: rows, error: null };
  };
  vi.mocked(api.query).mockImplementation(impl as never);
  return filters;
}

beforeEach(() => vi.clearAllMocks());

describe('plannedAmount', () => {
  it('reads a dollar amount and refuses a missing or negative one', () => {
    expect(plannedAmount({ planned_amount: '5000' })).toBe(5000);
    expect(plannedAmount({})).toBe('How much? A planned amount is required.');
    expect(plannedAmount({ planned_amount: -5 })).toBe('The planned amount cannot be negative.');
  });
});

describe('program_budget_line_update', () => {
  it('refuses without the approve flag and touches nothing', async () => {
    const out = await updateBudgetLine({ line_item_id: 'l1', planned_amount: 1 }, NP);
    expect(out.message).toBe(APPROVAL_REQUIRED);
    expect(api.query).not.toHaveBeenCalled();
    expect(api.updateWhere).not.toHaveBeenCalled();
  });

  it('updates a line scoped to the org and refuses a stale amount', async () => {
    const line = lineRow();
    const filters = routeQueries({ budget_line_items: [line] });
    const write = async () => {
      line.planned_amount = 15000;
      return { error: null };
    };
    vi.mocked(api.updateWhere).mockImplementation(write as never);
    const base = { ...APPROVED, line_item_id: 'l1', planned_amount: 15000 };

    const stale = await updateBudgetLine({ ...base, ...fromOk({ planned_amount: 9000 }) }, NP);
    expect(stale.message).toBe(STALE_REFUSAL);
    expect(api.updateWhere).not.toHaveBeenCalled();

    const ok = await updateBudgetLine({ ...base, ...fromOk({ planned_amount: 12000 }) }, NP);
    expect(ok.success).toBe(true);
    const [table, where, patch] = vi.mocked(api.updateWhere).mock.calls[0];
    expect(table).toBe('budget_line_items');
    expect(where).toEqual({ id: 'l1', nonprofit_id: NP });
    expect(patch).toMatchObject({ planned_amount: 15000 });
    const scoped = filters.every((eqs) => eqs.some(([c, v]) => c === 'nonprofit_id' && v === NP));
    expect(scoped).toBe(true);
  });

  it('refuses a line outside the org', async () => {
    routeQueries({ budget_line_items: [{ ...lineRow(), nonprofit_id: 'np-other' }] });
    const out = await updateBudgetLine({ ...APPROVED, line_item_id: 'l1', planned_amount: 1 }, NP);
    expect(out.success).toBe(false);
    expect(api.updateWhere).not.toHaveBeenCalled();
  });
});

describe('program_budget_line_add', () => {
  it('adds one line on the active budget', async () => {
    routeQueries({
      nonprofit_programs: [PROGRAM],
      budgets: [ACTIVE_BUDGET],
      budget_line_items: [],
    });
    vi.mocked(api.create).mockResolvedValue({ data: { id: 'l9' }, error: null } as never);
    const ok = await addBudgetLine({ ...APPROVED, program_id: 'p1', planned_amount: '5000' }, NP);
    expect(ok.success).toBe(true);
    expect(api.create).toHaveBeenCalledWith('budget_line_items', {
      nonprofit_id: NP,
      budget_id: 'b1',
      program_id: 'p1',
      planned_amount: 5000,
    });
  });

  it('refuses a second line, a missing budget, two active budgets and no approval', async () => {
    const add = { ...APPROVED, program_id: 'p1', planned_amount: 1 };
    routeQueries({
      nonprofit_programs: [PROGRAM],
      budgets: [ACTIVE_BUDGET],
      budget_line_items: [lineRow()],
    });
    expect((await addBudgetLine(add, NP)).success).toBe(false);
    routeQueries({ nonprofit_programs: [PROGRAM], budgets: [] });
    expect((await addBudgetLine(add, NP)).message).toContain('no active budget');
    routeQueries({
      nonprofit_programs: [PROGRAM],
      budgets: [ACTIVE_BUDGET, { ...ACTIVE_BUDGET, id: 'b2' }],
    });
    expect((await addBudgetLine(add, NP)).message).toContain('More than one budget');
    const unapproved = await addBudgetLine({ program_id: 'p1', planned_amount: 1 }, NP);
    expect(unapproved.message).toBe(APPROVAL_REQUIRED);
    expect(api.create).not.toHaveBeenCalled();
  });
});
