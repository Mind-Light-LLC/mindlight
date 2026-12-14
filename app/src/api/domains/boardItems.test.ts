import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The two-table read and the one stage move, against a builder mock that
 * records every call. What matters: drafts never reach the board (the status
 * filter), both reads are bounded, the move is by id and returns the row, and
 * the stage move refuses anything outside open / in_progress / done so
 * approval is never decided here.
 */
const calls: { table: string; op: string; args: unknown[] }[] = [];
let refuse: string | null = null;

const outcome = (table: string, single: boolean) =>
  refuse === table
    ? { data: null, error: { code: '42501', message: 'permission denied' } }
    : { data: single ? { id: `${table}-row` } : [{ id: `${table}-row` }], error: null };

function builder(table: string) {
  const chain: Record<string, unknown> = {};
  const record = (op: string, ...args: unknown[]) => {
    calls.push({ table, op, args });
    return chain;
  };
  Object.assign(chain, {
    select: (...a: unknown[]) => record('select', ...a),
    update: (...a: unknown[]) => record('update', ...a),
    eq: (...a: unknown[]) => record('eq', ...a),
    in: (...a: unknown[]) => record('in', ...a),
    order: (...a: unknown[]) => record('order', ...a),
    limit: (...a: unknown[]) => {
      record('limit', ...a);
      return Promise.resolve(outcome(table, false));
    },
    single: () => {
      record('single');
      return Promise.resolve(outcome(table, true));
    },
  });
  return chain;
}

vi.mock('@api/client', () => ({
  default: { supabase: { from: (table: string) => builder(table) } },
}));

const { boardItemsApi, BOARD_TASK_MOVES } = await import('./boardItems');

const callsFor = (table: string) => calls.filter((c) => c.table === table);

beforeEach(() => {
  calls.length = 0;
  refuse = null;
});

describe('boardItemsApi.list', () => {
  it('reads both tables for the org, bounded, and keeps drafts off the board', async () => {
    const result = await boardItemsApi.list('org-1');
    expect(result.error).toBeNull();
    expect(result.data?.tasks).toEqual([{ id: 'nonprofit_member_tasks-row' }]);
    expect(result.data?.workItems).toEqual([{ id: 'phil_work_items-row' }]);

    const tasks = callsFor('nonprofit_member_tasks');
    expect(tasks.find((c) => c.op === 'eq')?.args).toEqual(['nonprofit_id', 'org-1']);
    expect(tasks.find((c) => c.op === 'limit')?.args).toEqual([200]);

    const items = callsFor('phil_work_items');
    expect(items.find((c) => c.op === 'eq')?.args).toEqual(['nonprofit_id', 'org-1']);
    const statuses = items.find((c) => c.op === 'in')?.args[1] as readonly string[];
    expect(statuses).toContain('pending_approval');
    expect(statuses).not.toContain('draft');
    expect(items.find((c) => c.op === 'limit')?.args).toEqual([100]);
  });

  it('surfaces a refused read as an Error', async () => {
    refuse = 'phil_work_items';
    const result = await boardItemsApi.list('org-1');
    expect(result.data).toBeNull();
    expect(result.error).toBeInstanceOf(Error);
    expect(result.error?.message).toBe('permission denied');
  });
});

describe('boardItemsApi.moveTask', () => {
  it('owns exactly three stages', () => {
    expect([...BOARD_TASK_MOVES].sort()).toEqual(['done', 'in_progress', 'open']);
  });

  it('stamps completed_at on done and clears it on the way back', async () => {
    const done = await boardItemsApi.moveTask('task-1', 'done');
    expect(done.error).toBeNull();
    expect(done.data).toEqual({ id: 'nonprofit_member_tasks-row' });
    const first = callsFor('nonprofit_member_tasks');
    const patch = first.find((c) => c.op === 'update')?.args[0] as Record<string, unknown>;
    expect(patch.status).toBe('done');
    expect(typeof patch.completed_at).toBe('string');
    expect(first.find((c) => c.op === 'eq')?.args).toEqual(['id', 'task-1']);
    expect(first.some((c) => c.op === 'single')).toBe(true);

    calls.length = 0;
    await boardItemsApi.moveTask('task-1', 'in_progress');
    const again = callsFor('nonprofit_member_tasks').find((c) => c.op === 'update')?.args[0];
    expect(again).toEqual({ status: 'in_progress', completed_at: null });
  });

  it('refuses to move a task into or out of approval', async () => {
    const result = await boardItemsApi.moveTask('task-1', 'pending_approval');
    expect(result.data).toBeNull();
    expect(result.error?.message).toMatch(/only moves a task/);
    expect(calls).toHaveLength(0);
  });

  it('surfaces a refused update as an Error', async () => {
    refuse = 'nonprofit_member_tasks';
    const result = await boardItemsApi.moveTask('task-1', 'open');
    expect(result.data).toBeNull();
    expect(result.error?.message).toBe('permission denied');
  });
});
