import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase, MATE, ORG, seedEditDb, staged, type FakeEditDb } from './fakeEditDb';

/**
 * `member_task_update`: board stages only, by the task's assigner or assignee.
 * Driven through the registered handler map, so the lazy import is exercised too.
 */

const db: { current: FakeEditDb } = { current: seedEditDb() };

vi.mock('@api/client', () => ({
  default: {
    get supabase() {
      return fakeSupabase(db.current);
    },
    rpc: async (_name: string, _args: Record<string, unknown>) => ({
      data: db.current.rpcResult,
      error: null,
    }),
  },
}));

import { memberTaskHandlers } from '../memberTasks';

const APPROVED = { executeImmediately: true };

beforeEach(() => {
  db.current = seedEditDb();
});

it('nothing runs before approval', async () => {
  const res = await memberTaskHandlers.member_task_update(
    { task_id: 'task-1', status: 'done' },
    ORG,
  );
  expect(res.success).toBe(false);
  expect(res.message).toMatch(/only after it is approved/);
  expect(db.current.writes).toHaveLength(0);
});

describe('member_task_update', () => {
  const run = (p: Record<string, unknown>) =>
    memberTaskHandlers.member_task_update({ ...APPROVED, ...p }, ORG);

  it('marks a task done and stamps completed_at, as the board does', async () => {
    const res = await run({
      task_id: 'task-1',
      status: 'done',
      __from: staged({ status: 'open' }),
    });
    expect(res.success).toBe(true);
    expect(db.current.writes[0].values.status).toBe('done');
    expect(typeof db.current.writes[0].values.completed_at).toBe('string');
  });

  it('refuses a stale stage', async () => {
    db.current.tables.nonprofit_member_tasks[0].status = 'in_progress';
    const res = await run({
      task_id: 'task-1',
      status: 'done',
      __from: staged({ status: 'open' }),
    });
    expect(res.message).toMatch(/changed since Phil proposed it/);
    expect(db.current.writes).toHaveLength(0);
  });

  it('refuses a caller who neither posted nor holds the task', async () => {
    db.current.userId = MATE;
    const res = await run({ task_id: 'task-1', status: 'in_progress' });
    expect(res.message).toMatch(/Only the person who posted/);
    expect(db.current.writes).toHaveLength(0);
  });

  it('only moves between the board stages, and never out of waiting for approval', async () => {
    expect((await run({ task_id: 'task-1', status: 'cancelled' })).message).toMatch(
      /must be one of/,
    );
    db.current.tables.nonprofit_member_tasks[0].status = 'pending_approval';
    expect((await run({ task_id: 'task-1', status: 'done' })).message).toMatch(
      /waiting for approval/,
    );
    expect(db.current.writes).toHaveLength(0);
  });
});
