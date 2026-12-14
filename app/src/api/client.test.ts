import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getEdgeInvokeDetails } from '@lib/edgeInvokeDetails';

interface InvokeCallOptions {
  body?: Record<string, unknown>;
  headers?: Record<string, string>;
}

const supabaseMocks = vi.hoisted(() => ({
  invoke: vi.fn(),
  getSession: vi.fn(async () => ({
    data: { session: { access_token: 'session-jwt-token' } },
  })),
}));

vi.mock('@lib/supabaseClient', () => ({
  supabase: {
    functions: { invoke: supabaseMocks.invoke },
    auth: { getSession: supabaseMocks.getSession },
  },
}));

import {
  ApiClient,
  PRINCIPAL_ID_HEADER,
  api,
  getPrincipalContext,
  setPrincipalContext,
} from './client';

describe('src/api/client principal context and header propagation', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setPrincipalContext(null, null);
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key');
    supabaseMocks.getSession.mockResolvedValue({
      data: { session: { access_token: 'session-jwt-token' } },
    });
    supabaseMocks.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    setPrincipalContext(null, null);
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  describe('setPrincipalContext and getPrincipalContext', () => {
    it('defaults to null principalId and null principalKind', () => {
      expect(getPrincipalContext()).toEqual({
        principalId: null,
        principalKind: null,
      });
      expect(api.getPrincipalContext()).toEqual({
        principalId: null,
        principalKind: null,
      });
    });

    it('trims principalId and principalKind and normalizes blank kind to null', () => {
      setPrincipalContext('  p-board-42  ', '  board  ');
      expect(getPrincipalContext()).toEqual({
        principalId: 'p-board-42',
        principalKind: 'board',
      });
      expect(api.getPrincipalContext()).toEqual({
        principalId: 'p-board-42',
        principalKind: 'board',
      });

      api.setPrincipalContext('p-donor-7', '   ');
      expect(getPrincipalContext()).toEqual({
        principalId: 'p-donor-7',
        principalKind: null,
      });

      setPrincipalContext('p-foundation-3');
      expect(getPrincipalContext()).toEqual({
        principalId: 'p-foundation-3',
        principalKind: null,
      });
    });

    it('clears both principalId and principalKind when given null or whitespace-only id', () => {
      setPrincipalContext('p-board-42', 'board');
      setPrincipalContext('   ', 'board');
      expect(getPrincipalContext()).toEqual({
        principalId: null,
        principalKind: null,
      });

      api.setPrincipalContext('p-np-1', 'nonprofit');
      api.setPrincipalContext(null, 'nonprofit');
      expect(api.getPrincipalContext()).toEqual({
        principalId: null,
        principalKind: null,
      });
    });

    it('seeds newly constructed ApiClient instances from pending state while isolating per-instance updates', () => {
      setPrincipalContext('p-shared-seed', 'foundation');
      const secondaryClient = new ApiClient();
      expect(secondaryClient.getPrincipalContext()).toEqual({
        principalId: 'p-shared-seed',
        principalKind: 'foundation',
      });

      secondaryClient.setPrincipalContext('p-secondary-only', 'auditor');
      expect(secondaryClient.getPrincipalContext()).toEqual({
        principalId: 'p-secondary-only',
        principalKind: 'auditor',
      });
      expect(api.getPrincipalContext()).toEqual({
        principalId: 'p-shared-seed',
        principalKind: 'foundation',
      });
    });
  });

  describe('x-ml-principal-id header propagation and clearing', () => {
    it('omits x-ml-principal-id when no principal context is active', async () => {
      const res = await api.invoke('phil', { action: 'chat', prompt: 'hello' });
      expect(res).toEqual({ data: { ok: true }, error: null });
      expect(supabaseMocks.invoke).toHaveBeenCalledTimes(1);
      const options = supabaseMocks.invoke.mock.calls[0]?.[1] as InvokeCallOptions | undefined;
      expect(options?.headers?.[PRINCIPAL_ID_HEADER]).toBeUndefined();
    });

    it('propagates x-ml-principal-id when active, honors accessToken override, and clears header after reset', async () => {
      setPrincipalContext('  p-board-88  ', 'board');

      await api.invoke(
        'phil',
        { action: 'chat', nonprofitId: 'np-1' },
        { accessToken: '  override-jwt  ' },
      );
      expect(supabaseMocks.invoke).toHaveBeenCalledTimes(1);
      const activeCall = supabaseMocks.invoke.mock.calls[0]?.[1] as InvokeCallOptions | undefined;
      expect(activeCall?.headers?.[PRINCIPAL_ID_HEADER]).toBe('p-board-88');
      expect(activeCall?.headers?.Authorization).toBe('Bearer override-jwt');

      setPrincipalContext(null);
      await api.invoke('phil', { action: 'chat', nonprofitId: 'np-1' });
      expect(supabaseMocks.invoke).toHaveBeenCalledTimes(2);
      const clearedCall = supabaseMocks.invoke.mock.calls[1]?.[1] as InvokeCallOptions | undefined;
      expect(clearedCall?.headers?.[PRINCIPAL_ID_HEADER]).toBeUndefined();
    });

    it('falls back to anon key Authorization and propagates x-ml-principal-id on direct fetch fallback', async () => {
      supabaseMocks.getSession.mockRejectedValueOnce(new Error('auth unavailable'));
      supabaseMocks.invoke.mockResolvedValueOnce({
        data: null,
        error: {
          name: 'FunctionsFetchError',
          message: 'Failed to send a request to the Edge Function',
        },
      });

      const fetchSpy = vi.fn(
        async () =>
          new Response(JSON.stringify({ projected: true }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
      );
      vi.stubGlobal('fetch', fetchSpy);

      api.setPrincipalContext('p-grantor-11', 'foundation');
      const result = await api.invoke('phil', { action: 'projected_read' });

      expect(result).toEqual({ data: { projected: true }, error: null });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      const [url, init] = fetchSpy.mock.calls[0] as unknown as [
        string,
        { method?: string; headers?: Record<string, string>; body?: string },
      ];
      expect(url).toBe('https://example.supabase.co/functions/v1/phil');
      expect(init.method).toBe('POST');
      expect(init.headers?.[PRINCIPAL_ID_HEADER]).toBe('p-grantor-11');
      expect(init.headers?.Authorization).toBe('Bearer anon-test-key');
      expect(init.headers?.apikey).toBe('anon-test-key');
      expect(init.body).toBe(JSON.stringify({ action: 'projected_read' }));
    });

    it('records edge invoke details and sanitizes raw leak errors during active principal invoke', async () => {
      api.setPrincipalContext('p-board-12', 'board');

      supabaseMocks.invoke.mockResolvedValueOnce({
        data: null,
        error: {
          name: 'FunctionsHttpError',
          message: 'Edge Function returned a non-2xx status code',
          context: new Response(
            JSON.stringify({ error: 'permission denied for table donor_gifts' }),
            { status: 403, headers: { 'Content-Type': 'application/json' } },
          ),
        },
      });

      const leaked = await api.invoke('phil', { action: 'chat' });
      expect(leaked.data).toBeNull();
      expect(leaked.error?.message).toContain('support@mindlight.studio');
      expect(leaked.error?.message).not.toContain('donor_gifts');
      expect(getEdgeInvokeDetails(leaked.error)?.status).toBe(403);

      const fetchErrorSpy = vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              error: 'Hat membership inactive for requested principal.',
              code: 'HAT_DENIED',
              correlation_id: 'corr-echo-1',
            }),
            { status: 403, headers: { 'Content-Type': 'application/json' } },
          ),
      );
      vi.stubGlobal('fetch', fetchErrorSpy);
      supabaseMocks.invoke.mockResolvedValueOnce({
        data: null,
        error: {
          name: 'FunctionsHttpError',
          message: 'Edge Function returned a non-2xx status code',
        },
      });

      const denied = await api.invoke('phil', { action: 'chat' });
      expect(denied.data).toBeNull();
      expect(denied.error?.message).toBe('Hat membership inactive for requested principal.');
      expect(getEdgeInvokeDetails(denied.error)).toMatchObject({
        functionName: 'phil',
        status: 403,
        responseCode: 'HAT_DENIED',
        correlationId: 'corr-echo-1',
      });
    });

    it('enforces timeoutMs ceiling when a principal context is active', async () => {
      vi.useFakeTimers();
      api.setPrincipalContext('p-board-timeout', 'board');
      supabaseMocks.invoke.mockImplementationOnce(
        () =>
          new Promise(() => {
            // Intentionally unresolved to exercise timeout ceiling.
          }),
      );

      const pending = api.invoke('phil', { action: 'chat' }, { timeoutMs: 250 });
      await vi.advanceTimersByTimeAsync(300);
      const timedOut = await pending;

      expect(timedOut.data).toBeNull();
      expect(timedOut.error?.message).toBe(
        'The phil service is taking too long to respond. Please retry.',
      );
    });
  });
});
