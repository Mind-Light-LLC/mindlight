/**
 * Wave 1 repro (MAP-3, MAP-4): the public profile fetch on real prod shapes.
 *
 * Prod 2026-09-24: 83 of 629 active names contain "foundation", 136 contain
 * "inc", 52 contain "church"; 2 rows sit at status = 'pending_review' (one is the
 * smoke org) and the anon SELECT policy on `nonprofits` is `(true OR true)`, so
 * status is only ever enforced client-side.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';

type QueryResult = { data: unknown; error: Error | null };
type BuilderCall = { method: string; args: unknown[] };

const { queue, query, calls } = vi.hoisted(() => {
  const queue: QueryResult[] = [];
  // One list of builder calls per api.query call, so a test can read the filters a
  // query carried. The results themselves come from `queue`, not from the filters.
  const calls: BuilderCall[][] = [];
  const query = vi.fn(async (_table: string, build: unknown): Promise<QueryResult> => {
    const recorded: BuilderCall[] = [];
    calls.push(recorded);
    const recorder: Record<string, unknown> = new Proxy(
      {},
      {
        get:
          (_target, method: string) =>
          (...args: unknown[]) => {
            recorded.push({ method, args });
            return recorder;
          },
      },
    );
    if (typeof build === 'function') build(recorder);
    const next = queue.shift();
    if (!next) throw new Error('unexpected api.query call');
    return next;
  });
  return { queue, query, calls };
});

function carriesPublishedFilter(recorded: BuilderCall[]): boolean {
  const statusActive = recorded.some(
    (c) => c.method === 'eq' && c.args[0] === 'status' && c.args[1] === 'active',
  );
  const notHidden = recorded.some(
    (c) => c.method === 'not' && c.args[0] === 'is_hidden' && c.args[2] === true,
  );
  return statusActive && notHidden;
}

vi.mock('@api', () => ({
  api: { query: (table: string, build: unknown) => query(table, build) },
}));

import { fetchDiscoveryProfile, resolveNonprofitRouteId } from './fetchDiscoveryProfile';

beforeEach(() => {
  queue.length = 0;
  calls.length = 0;
  query.mockClear();
});

describe('resolveNonprofitRouteId on a real name corpus', () => {
  it('returns null for an unknown slug instead of the first org whose name contains the word', async () => {
    // Direct id lookup misses, then the ilike fallback returns two of the 83
    // "foundation" rows, neither of which slugifies to the requested route.
    queue.push({ data: null, error: null });
    queue.push({
      data: [
        { id: 'np-a', name: 'Alpha Foundation' },
        { id: 'np-b', name: 'Beta Foundation Inc' },
      ],
      error: null,
    });

    await expect(resolveNonprofitRouteId('foundation')).resolves.toBeNull();
  });

  it('resolves an exact name slug, and only among published rows', async () => {
    queue.push({ data: [], error: null });
    queue.push({
      data: [
        { id: 'np-a', name: 'Alpha Foundation', status: 'active', is_hidden: null },
        { id: 'np-b', name: "St. Mary's House", status: 'active', is_hidden: false },
      ],
      error: null,
    });

    await expect(resolveNonprofitRouteId('st-mary-s-house')).resolves.toBe('np-b');
    expect(calls).toHaveLength(2);
    expect(calls.every(carriesPublishedFilter)).toBe(true);
    const namePattern = calls[1].find((c) => c.method === 'ilike');
    expect(namePattern?.args).toEqual(['name', '%st%mary%s%house%']);
  });

  it('matches an id exactly, never as an ilike pattern', async () => {
    queue.push({
      data: [{ id: 'mind-light-org', status: 'active', is_hidden: null }],
      error: null,
    });

    await expect(resolveNonprofitRouteId('Mind-Light-Org')).resolves.toBe('mind-light-org');
    const idLookup = calls[0];
    expect(idLookup.some((c) => c.method === 'ilike' || c.method === 'or')).toBe(false);
    expect(idLookup.find((c) => c.method === 'in')?.args).toEqual([
      'id',
      ['Mind-Light-Org', 'mind-light-org'],
    ]);
    expect(carriesPublishedFilter(idLookup)).toBe(true);
  });

  it('does not resolve a held row even if the query returns it', async () => {
    queue.push({
      data: [{ id: 'mind-light-test-nonprofit', status: 'pending_review', is_hidden: false }],
      error: null,
    });
    queue.push({ data: [], error: null });

    await expect(resolveNonprofitRouteId('mind-light-test-nonprofit')).resolves.toBeNull();
  });
});

describe('fetchDiscoveryProfile on a held row', () => {
  it('does not render a public profile for a status = pending_review row', async () => {
    // The row shape the smoke org and the other held row carry in prod.
    queue.push({
      data: {
        id: 'np-held',
        name: 'Held Org',
        status: 'pending_review',
        is_hidden: false,
        verification_status: 'unverified',
        plan_type: 'verified',
      },
      error: null,
    });
    // extended columns, programs, campaigns, admins, events, volunteer opportunities
    for (let i = 0; i < 6; i += 1) queue.push({ data: [], error: null });

    await expect(fetchDiscoveryProfile('np-held')).rejects.toThrow();
  });

  it('does not render a hidden row', async () => {
    queue.push({ data: { id: 'np-hidden', status: 'active', is_hidden: true }, error: null });
    for (let i = 0; i < 6; i += 1) queue.push({ data: [], error: null });

    await expect(fetchDiscoveryProfile('np-hidden')).rejects.toThrow();
  });

  it('renders an active row whose is_hidden is null', async () => {
    queue.push({
      data: { id: 'np-live', name: 'Live Org', status: 'active', is_hidden: null },
      error: null,
    });
    for (let i = 0; i < 6; i += 1) queue.push({ data: [], error: null });

    const record = await fetchDiscoveryProfile('np-live');
    expect(record.id).toBe('np-live');
    expect(carriesPublishedFilter(calls[0])).toBe(true);
  });
});
