import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSupabase, ORG, seedEditDb, staged, type FakeEditDb } from './fakeEditDb';

/**
 * `org_profile_update`: writes only approved, current, Giving Map profile fields on the session org.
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
  const res = await teamHandlers.org_profile_update({ name: 'New Name' }, ORG);
  expect(res.success).toBe(false);
  expect(res.message).toMatch(/only after it is approved/);
  expect(db.current.writes).toHaveLength(0);
});

describe('org_profile_update', () => {
  const run = (p: Record<string, unknown>) =>
    teamHandlers.org_profile_update({ ...APPROVED, ...p }, ORG);

  it('writes the changed fields on the session org only', async () => {
    const res = await run({
      name: ' Bright Futures ',
      website_url: 'https://bf.org',
      __from: staged({ name: 'Old Name', website_url: null }),
    });
    expect(res.success).toBe(true);
    expect(db.current.writes).toEqual([
      { table: 'nonprofits', values: { name: 'Bright Futures', website_url: 'https://bf.org' } },
    ]);
  });

  it('refuses a stale from and writes nothing', async () => {
    db.current.tables.nonprofits[0].name = 'Renamed Meanwhile';
    const res = await run({ name: 'Bright Futures', __from: staged({ name: 'Old Name' }) });
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/changed since Phil proposed it/);
    expect(db.current.writes).toHaveLength(0);
  });

  it('ignores a change to a field this edit does not write', async () => {
    db.current.tables.nonprofits[0].tagline = 'Edited by a teammate';
    const res = await run({
      name: 'New',
      __from: staged({ name: 'Old Name', tagline: 'Old tag' }),
    });
    expect(res.success).toBe(true);
  });

  it('refuses a blank name and a bad link, and ignores Settings-only fields', async () => {
    expect((await run({ name: '  ' })).message).toMatch(/needs a name/);
    expect((await run({ website_url: 'bf.org' })).message).toMatch(/https/);
    expect((await run({ contact_email: 'a@b.org' })).message).toMatch(/nothing to change/);
    expect(db.current.writes).toHaveLength(0);
  });

  it('reports a refusal when the row policy updates nothing', async () => {
    db.current.policy.nonprofits = () => false;
    const res = await run({ tagline: 'New', __from: staged({ tagline: 'Old tag' }) });
    expect(res.success).toBe(false);
    expect(res.message).toMatch(/cannot edit the organization profile/);
  });
});
