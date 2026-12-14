import { describe, expect, it } from 'vitest';
import { fakeSupabase, ORG, seedEditDb, staged } from './fakeEditDb';

/** The fake the handler tests rely on behaves like the calls it stands in for. */

describe('fakeEditDb', () => {
  it('reads one row by filters and null-matches with is()', async () => {
    const db = seedEditDb();
    const client = fakeSupabase(db);
    const one = await client
      .from('nonprofit_team')
      .select('id')
      .eq('id', 'tm-1')
      .eq('nonprofit_id', ORG)
      .maybeSingle();
    expect((one.data as { id: string }).id).toBe('tm-1');
    const none = await client
      .from('nonprofit_team')
      .select('id')
      .eq('id', 'tm-1')
      .eq('nonprofit_id', 'org-2')
      .maybeSingle();
    expect(none.data).toBeNull();
    const res = await client
      .from('nonprofit_team')
      .update({ job_title: 'x' })
      .eq('id', 'tm-pending')
      .is('job_title', null)
      .select('id');
    expect(res.data).toEqual([{ id: 'tm-pending' }]);
  });

  it('applies a policy that refuses a write as zero rows', async () => {
    const db = seedEditDb();
    db.policy.nonprofits = () => false;
    const res = await fakeSupabase(db)
      .from('nonprofits')
      .update({ name: 'x' })
      .eq('id', ORG)
      .select('id');
    expect(res.data).toEqual([]);
    expect(db.writes).toHaveLength(0);
  });

  it('builds a stage-time from', () => {
    expect(staged({ status: 'open' })).toEqual({ read: 'ok', values: { status: 'open' } });
  });
});
