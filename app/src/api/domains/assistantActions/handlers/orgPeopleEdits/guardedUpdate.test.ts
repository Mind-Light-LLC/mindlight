import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase, ORG, seedEditDb, staged, type FakeEditDb } from './fakeEditDb';

/**
 * The one write path behind the edits: approval flag, tenant-scoped read, stale
 * refusal, authorize hook, compare-and-set write, and the zero-row re-read.
 */

const db: { current: FakeEditDb } = { current: seedEditDb() };

vi.mock('@api/client', () => ({
  default: {
    get supabase() {
      return fakeSupabase(db.current);
    },
  },
}));

import { guardedUpdate, NOT_APPROVED, type GuardedUpdateSpec } from './guardedUpdate';

const spec = (over: Partial<GuardedUpdateSpec> = {}): GuardedUpdateSpec => ({
  table: 'nonprofit_team',
  rowId: 'tm-1',
  isOrgRow: false,
  readColumns: ['status'],
  columns: { status: 'status' },
  patch: { status: 'inactive' },
  notFound: 'not found',
  denied: 'denied',
  success: 'done',
  ...over,
});

const APPROVED = { executeImmediately: true };

beforeEach(() => {
  db.current = seedEditDb();
});

describe('guardedUpdate', () => {
  it('writes nothing without approval', async () => {
    expect((await guardedUpdate({}, ORG, spec())).message).toBe(NOT_APPROVED);
    expect(db.current.writes).toHaveLength(0);
  });

  it("reads another organization's row as not found", async () => {
    const res = await guardedUpdate(APPROVED, ORG, spec({ rowId: 'tm-other' }));
    expect(res.message).toBe('not found');
  });

  it('writes on success and reports what changed', async () => {
    const res = await guardedUpdate(
      { ...APPROVED, __from: staged({ status: 'active' }) },
      ORG,
      spec(),
    );
    expect(res.success).toBe(true);
    expect(res.data).toEqual({ id: 'tm-1', changed: ['status'] });
  });

  it('stops on the authorize hook before writing', async () => {
    const res = await guardedUpdate(APPROVED, ORG, spec({ authorize: async () => 'no' }));
    expect(res.message).toBe('no');
    expect(db.current.writes).toHaveLength(0);
  });

  it('reports a policy refusal when zero rows update and nothing moved', async () => {
    db.current.policy.nonprofit_team = () => false;
    const res = await guardedUpdate(
      { ...APPROVED, __from: staged({ status: 'active' }) },
      ORG,
      spec(),
    );
    expect(res.message).toBe('denied');
  });

  it('refuses when there is nothing to change', async () => {
    const res = await guardedUpdate(APPROVED, ORG, spec({ patch: {} }));
    expect(res.message).toMatch(/nothing to change/);
  });
});
