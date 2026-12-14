import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase, ORG, seedEditDb, staged, type FakeEditDb } from './fakeEditDb';

/**
 * `team_member_update`: active or inactive only, for a member the approver may manage.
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

import { teamHandlers } from '../team';

const APPROVED = { executeImmediately: true };

beforeEach(() => {
  db.current = seedEditDb();
});

it('nothing runs before approval', async () => {
  const res = await teamHandlers.team_member_update({ member_id: 'tm-1', status: 'inactive' }, ORG);
  expect(res.success).toBe(false);
  expect(res.message).toMatch(/only after it is approved/);
  expect(db.current.writes).toHaveLength(0);
});

describe('team_member_update', () => {
  const run = (p: Record<string, unknown>) =>
    teamHandlers.team_member_update({ ...APPROVED, ...p }, ORG);

  it('sets a member inactive when the caller may manage them', async () => {
    const res = await run({
      member_id: 'tm-1',
      status: 'inactive',
      __from: staged({ status: 'active' }),
    });
    expect(res.success).toBe(true);
    expect(db.current.writes[0]).toEqual({
      table: 'nonprofit_team',
      values: { status: 'inactive' },
    });
  });

  it('refuses when the caller may not manage the member', async () => {
    db.current.rpcResult = false;
    const res = await run({ member_id: 'tm-1', status: 'inactive' });
    expect(res.success).toBe(false);
    expect(db.current.writes).toHaveLength(0);
  });

  it('refuses a stale from', async () => {
    db.current.tables.nonprofit_team[0].status = 'inactive';
    const res = await run({
      member_id: 'tm-1',
      status: 'active',
      __from: staged({ status: 'active' }),
    });
    expect(res.message).toMatch(/changed since Phil proposed it/);
    expect(db.current.writes).toHaveLength(0);
  });

  it("cannot reach another organization's member", async () => {
    const res = await run({ member_id: 'tm-other', status: 'inactive' });
    expect(res.message).toMatch(/could not find that team member/);
  });

  it('never activates an open invitation, and writes nothing but status', async () => {
    expect((await run({ member_id: 'tm-pending', status: 'active' })).message).toMatch(
      /accepted their invitation/,
    );
    expect((await run({ member_id: 'tm-1', status: 'owner' })).message).toMatch(/must be one of/);
    expect((await run({ member_id: 'tm-1', job_title: 'Director' })).message).toMatch(/new status/);
    expect(db.current.writes).toHaveLength(0);
  });
});
