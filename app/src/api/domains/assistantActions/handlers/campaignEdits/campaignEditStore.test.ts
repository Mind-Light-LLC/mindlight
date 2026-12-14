import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The data access behind the campaign edit handlers. Every read and write must
 * be constrained to the record id AND the caller's org, carry an explicit row
 * bound, and report a write that touched no row (RLS filtered) as no row.
 */

type Call = { method: string; args: unknown[] };

const fake: {
  calls: Call[];
  result: { data: unknown; error: { message?: string } | null };
  available: boolean;
} = { calls: [], result: { data: [], error: null }, available: true };

function chain(): Record<string, unknown> {
  const builder: Record<string, unknown> = {};
  for (const method of ['from', 'select', 'update', 'insert', 'eq', 'limit']) {
    builder[method] = (...args: unknown[]) => {
      fake.calls.push({ method, args });
      return builder;
    };
  }
  builder.then = (resolve: (value: typeof fake.result) => unknown) =>
    Promise.resolve(resolve(fake.result));
  return builder;
}

vi.mock('@api/client', () => ({
  default: {
    get supabase() {
      return fake.available ? chain() : null;
    },
  },
}));

import { insertNeed, readOwnRow, updateOwnRow } from './campaignEditStore';

const steps = () => fake.calls.map((c) => [c.method, ...c.args]);

beforeEach(() => {
  fake.calls = [];
  fake.result = { data: [], error: null };
  fake.available = true;
});

describe('readOwnRow', () => {
  it('reads one row scoped to id and org, with a bound', async () => {
    fake.result = { data: [{ id: 'c1', name: 'Spring' }], error: null };
    const out = await readOwnRow('campaigns', 'c1', 'np-1');
    expect(out).toEqual({ row: { id: 'c1', name: 'Spring' }, error: null });
    const recorded = steps();
    expect(recorded[0]).toEqual(['from', 'campaigns']);
    expect(recorded).toContainEqual(['eq', 'id', 'c1']);
    expect(recorded).toContainEqual(['eq', 'nonprofit_id', 'np-1']);
    expect(recorded).toContainEqual(['limit', 1]);
  });

  it('selects the need columns for campaign_needs', async () => {
    await readOwnRow('campaign_needs', 'n1', 'np-1');
    const select = fake.calls.find((c) => c.method === 'select');
    expect(String(select?.args[0])).toContain('quantity_needed');
  });

  it('reports no row and errors plainly', async () => {
    expect(await readOwnRow('campaigns', 'c-none', 'np-1')).toEqual({ row: null, error: null });
    fake.result = { data: null, error: { message: 'boom' } };
    expect(await readOwnRow('campaigns', 'c1', 'np-1')).toEqual({ row: null, error: 'boom' });
    fake.result = { data: null, error: {} };
    expect((await readOwnRow('campaigns', 'c1', 'np-1')).error).toBe('Request failed');
  });

  it('refuses without a client', async () => {
    fake.available = false;
    const out = await readOwnRow('campaigns', 'c1', 'np-1');
    expect(out.row).toBeNull();
    expect(out.error).toMatch(/unavailable/);
  });
});

describe('updateOwnRow', () => {
  it('writes the patch scoped to id and org and reads back one row', async () => {
    fake.result = { data: [{ id: 'c1' }], error: null };
    const out = await updateOwnRow('campaigns', 'c1', 'np-1', { goal: 40000 });
    expect(out).toEqual({ row: { id: 'c1' }, error: null });
    const recorded = steps();
    expect(recorded).toContainEqual(['update', { goal: 40000 }]);
    expect(recorded).toContainEqual(['eq', 'id', 'c1']);
    expect(recorded).toContainEqual(['eq', 'nonprofit_id', 'np-1']);
    expect(recorded).toContainEqual(['select', 'id']);
    expect(recorded).toContainEqual(['limit', 1]);
  });

  it('reports an RLS-filtered write as no row', async () => {
    fake.result = { data: [], error: null };
    expect(await updateOwnRow('campaigns', 'c1', 'np-1', { goal: 1 })).toEqual({
      row: null,
      error: null,
    });
  });

  it('refuses without a client', async () => {
    fake.available = false;
    expect((await updateOwnRow('campaigns', 'c1', 'np-1', {})).error).toMatch(/unavailable/);
  });
});

describe('insertNeed', () => {
  it('inserts into campaign_needs and reads back one row', async () => {
    fake.result = { data: [{ id: 'n-new' }], error: null };
    const row = { campaign_id: 'c1', nonprofit_id: 'np-1', item_name: 'Pens' };
    expect(await insertNeed(row)).toEqual({ row: { id: 'n-new' }, error: null });
    const recorded = steps();
    expect(recorded[0]).toEqual(['from', 'campaign_needs']);
    expect(recorded).toContainEqual(['insert', row]);
    expect(recorded).toContainEqual(['limit', 1]);
  });

  it('refuses without a client', async () => {
    fake.available = false;
    expect((await insertNeed({})).error).toMatch(/unavailable/);
  });
});
