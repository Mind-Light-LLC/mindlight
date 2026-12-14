import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.hoisted(() => vi.fn());
const getSessionMock = vi.hoisted(() =>
  vi.fn(async () => ({ data: { session: { access_token: 'session-jwt' } } })),
);

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    functions: { invoke: invokeMock },
    auth: { getSession: getSessionMock },
  },
}));

import { resetFailedCallsForTests } from '@lib/monitoringFailedCalls';
import { getEdgeInvokeDetails } from '@lib/edgeInvokeDetails';
import { ApiClientBase } from './ApiClientBase';

describe('ApiClientBase.invoke double-POST prevention', () => {
  beforeEach(() => {
    resetFailedCallsForTests();
    invokeMock.mockReset();
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-key');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('does NOT re-POST via direct fetch when error.context already carries an HTTP status (empty 502/503/504/429)', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    for (const status of [429, 502, 503, 504]) {
      invokeMock.mockResolvedValueOnce({
        data: null,
        error: {
          name: 'FunctionsHttpError',
          message: 'Edge Function returned a non-2xx status code',
          context: new Response('', { status }),
        },
      });

      const client = new ApiClientBase();
      const res = await client.invoke('phil', { action: 'chat' });

      expect(res.data).toBeNull();
      expect(res.error).toBeInstanceOf(Error);
      expect(getEdgeInvokeDetails(res.error as Error)?.status).toBe(status);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('extracts plain-text 429 narrative error without re-POSTing via direct fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        name: 'FunctionsHttpError',
        message: 'Edge Function returned a non-2xx status code',
        context: new Response('Rate limit reached. Try again in a minute.', { status: 429 }),
      },
    });

    const client = new ApiClientBase();
    const res = await client.invoke('phil', { action: 'chat' });

    expect(res.data).toBeNull();
    expect((res.error as Error)?.message).toBe('Rate limit reached. Try again in a minute.');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('still falls back to direct fetch when error is a transport error with no HTTP status context', async () => {
    const fetchSpy = vi.fn(
      async () =>
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    );
    vi.stubGlobal('fetch', fetchSpy);

    invokeMock.mockResolvedValueOnce({
      data: null,
      error: {
        name: 'FunctionsFetchError',
        message: 'Failed to send a request to the Edge Function',
      },
    });

    const client = new ApiClientBase();
    const res = await client.invoke('phil', { action: 'ping' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(res).toEqual({ data: { ok: true }, error: null });
  });
});
