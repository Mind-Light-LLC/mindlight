import { describe, expect, it, vi } from 'vitest';

/**
 * Pins the invoke `timeoutMs` contract: a stalled edge round-trip settles to
 * `{data: null, error}` at the ceiling instead of holding the caller forever.
 * The create-account readiness poll depends on this to keep its spinner exits.
 */

const invokeMock = vi.fn();

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    functions: {
      invoke: (...args: unknown[]) => invokeMock(...args),
    },
    auth: {
      getSession: async () => ({ data: { session: null } }),
    },
  },
}));

import { ApiClientBase } from './ApiClientBase';

describe('ApiClientBase.invoke timeoutMs', () => {
  it('settles with an error at the ceiling when the request never returns', async () => {
    invokeMock.mockReturnValue(new Promise(() => {}));
    const client = new ApiClientBase();

    const started = Date.now();
    const { data, error } = await client.invoke('nonprofit-api', {}, { timeoutMs: 250 });
    const elapsed = Date.now() - started;

    expect(data).toBeNull();
    expect(error?.message).toMatch(/taking too long/);
    // Generous upper bound: the point is "bounded", not the exact tick.
    expect(elapsed).toBeLessThan(5_000);
  });

  it('returns the real result untouched when it beats the ceiling', async () => {
    invokeMock.mockResolvedValue({ data: { ok: true }, error: null });
    const client = new ApiClientBase();

    const { data, error } = await client.invoke('nonprofit-api', {}, { timeoutMs: 5_000 });
    expect(error).toBeNull();
    expect(data).toEqual({ ok: true });
  });

  it('without timeoutMs the behavior is the old one: wait as long as it takes', async () => {
    let release: (v: { data: unknown; error: null }) => void = () => {};
    invokeMock.mockReturnValue(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const client = new ApiClientBase();

    const pending = client.invoke('nonprofit-api', {});
    release({ data: { late: true }, error: null });
    const { data } = await pending;
    expect(data).toEqual({ late: true });
  });
});
