import { describe, expect, it, vi, beforeEach } from 'vitest';

/**
 * The handler is the execute-time body of the governed member-task-assign work
 * item. It inserts the task with the authenticated executor as assigner. These
 * tests assert validation, the insert shape, the signed-out guard, and error
 * surfacing. Drafting/approval/audit is exercised by the assistantActions layer.
 */

const state: {
  userId: string | null;
  insertValues: Record<string, unknown> | null;
  error: { message: string } | null;
} = { userId: 'poster', insertValues: null, error: null };

vi.mock('@api/client', () => ({
  default: {
    supabase: {
      auth: {
        getUser: async () => ({ data: { user: state.userId ? { id: state.userId } : null } }),
      },
      from: () => ({
        insert: (values: Record<string, unknown>) => {
          state.insertValues = values;
          return {
            select: () => ({
              single: async () => ({
                data: state.error ? null : { id: 'task-1' },
                error: state.error,
              }),
            }),
          };
        },
      }),
    },
  },
}));

import { memberTaskHandlers } from './memberTasks';

const handler = memberTaskHandlers['member-task-assign'];

beforeEach(() => {
  state.userId = 'poster';
  state.insertValues = null;
  state.error = null;
});

describe('member-task-assign handler', () => {
  it('rejects without an assignee and does not write', async () => {
    const res = await handler({ title: 'Review Q2' }, 'org');
    expect(res.success).toBe(false);
    expect(state.insertValues).toBeNull();
  });

  it('rejects without a title', async () => {
    const res = await handler({ assignee_profile_id: 'mate' }, 'org');
    expect(res.success).toBe(false);
  });

  it('inserts the task with the authenticated executor as assigner', async () => {
    const res = await handler(
      { assignee_profile_id: 'mate', title: 'Review Q2', body: 'before the board call' },
      'org',
    );
    expect(res.success).toBe(true);
    expect(state.insertValues).toMatchObject({
      nonprofit_id: 'org',
      assigner_profile_id: 'poster',
      assignee_profile_id: 'mate',
      title: 'Review Q2',
      body: 'before the board call',
      status: 'open',
      source: 'teammate',
    });
  });

  it('rejects when signed out and does not write', async () => {
    state.userId = null;
    const res = await handler({ assignee_profile_id: 'mate', title: 'Review Q2' }, 'org');
    expect(res.success).toBe(false);
    expect(state.insertValues).toBeNull();
  });

  it('surfaces an insert error', async () => {
    state.error = { message: 'new row violates row-level security policy' };
    const res = await handler({ assignee_profile_id: 'mate', title: 'Review Q2' }, 'org');
    expect(res.success).toBe(false);
    expect(res.message).toContain('row-level security');
  });
});
