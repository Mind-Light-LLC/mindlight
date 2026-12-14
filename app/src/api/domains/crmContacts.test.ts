/**
 * The bug: a request asking for 10,000 rows received exactly 1,000, because
 * PostgREST caps server-side, and nothing in the client could tell. These tests
 * model a capped server and assert the pager walks past it.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';

const rangeSpy = vi.fn();

/**
 * Set to make the query BUILDER throw, which is what a null or misconfigured
 * client does. The throw is raised here rather than from `rangeSpy` because a
 * `vi.fn()` that throws is recorded by vitest and fails the test even when the
 * code under test catches it correctly (verified: the catch runs and returns
 * the right value, and the test still goes red).
 */
let builderThrows: Error | null = null;

vi.mock('../client', () => ({
  api: {
    supabase: {
      from: () => {
        if (builderThrows) throw builderThrows;
        return {
          select: () => ({
            eq: () => {
              const q = {
                order: () => q,
                range: (from: number, to: number) => rangeSpy(from, to),
              };
              return q;
            },
          }),
        };
      },
    },
  },
}));

const { listCrmContacts } = await import('./crmContacts');

/** A table of `total` rows served through a server that never returns more than `cap`. */
function servedBy(total: number, cap = 1000) {
  return (from: number, to: number) => {
    const want = Math.min(to - from + 1, cap);
    const slice = Math.max(0, Math.min(total - from, want));
    return Promise.resolve({
      data: Array.from({ length: slice }, (_, i) => ({ id: `c${from + i}` })),
      error: null,
    });
  };
}

describe('listCrmContacts', () => {
  beforeEach(() => {
    rangeSpy.mockReset();
    builderThrows = null;
  });

  it('reads every contact past the server cap, not the first page', async () => {
    rangeSpy.mockImplementation(servedBy(4168));
    const { data, error, truncated } = await listCrmContacts('np-1');

    // The reported number was 1,000 of 4,168.
    expect(data).toHaveLength(4168);
    expect(error).toBeNull();
    expect(truncated).toBe(false);
  });

  it('never asks for a page bigger than the cap would honour', async () => {
    rangeSpy.mockImplementation(servedBy(4168));
    await listCrmContacts('np-1');

    for (const [from, to] of rangeSpy.mock.calls) {
      expect(to - from + 1).toBeLessThanOrEqual(1000);
    }
  });

  it('stops on the first short page rather than looping forever', async () => {
    rangeSpy.mockImplementation(servedBy(120));
    const { data } = await listCrmContacts('np-1');
    expect(data).toHaveLength(120);
    expect(rangeSpy).toHaveBeenCalledTimes(1);
  });

  it('handles a table that is an exact multiple of the page size', async () => {
    rangeSpy.mockImplementation(servedBy(1000));
    const { data } = await listCrmContacts('np-1');
    // 500, 500, then an empty page proving the end.
    expect(data).toHaveLength(1000);
    expect(rangeSpy).toHaveBeenCalledTimes(3);
  });

  it('says so when its own ceiling stops the walk', async () => {
    rangeSpy.mockImplementation(servedBy(60000));
    const { data, truncated } = await listCrmContacts('np-1');
    expect(truncated).toBe(true);
    expect(data.length).toBeGreaterThanOrEqual(50000);
  });

  it('returns the rows it did read when a later page fails, with the error', async () => {
    let call = 0;
    rangeSpy.mockImplementation((from: number, to: number) => {
      call += 1;
      if (call > 1) return Promise.resolve({ data: null, error: { message: 'connection lost' } });
      return servedBy(4168)(from, to);
    });

    const { data, error } = await listCrmContacts('np-1');
    expect(data).toHaveLength(500);
    expect(error?.message).toBe('connection lost');
  });

  it('never throws when the query builder blows up', async () => {
    builderThrows = new Error('boom');
    const { data, error } = await listCrmContacts('np-1');
    expect(data).toEqual([]);
    expect(error?.message).toBe('boom');
  });

  it('does not query at all without a nonprofit', async () => {
    const { data, error } = await listCrmContacts('');
    expect(data).toEqual([]);
    expect(error).toBeNull();
    expect(rangeSpy).not.toHaveBeenCalled();
  });
});
