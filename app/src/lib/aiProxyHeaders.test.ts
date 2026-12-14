import { afterEach, describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';

const authMocks = vi.hoisted(() => ({
  configured: true,
  accessToken: 'jwt-123' as string | null,
}));

vi.mock('@api/domains/auth', () => ({
  isAuthConfigured: () => authMocks.configured,
  getSessionAuth: async () => ({
    data: {
      session: authMocks.accessToken ? { access_token: authMocks.accessToken } : null,
    },
    error: null,
  }),
}));

const { buildAiProxyHeaders, fetchAiProxyJson, sha256Hex } = await import('./aiProxyHeaders');

describe('aiProxyHeaders', () => {
  afterEach(() => {
    authMocks.configured = true;
    authMocks.accessToken = 'jwt-123';
    vi.unstubAllGlobals();
  });

  it('hashes like node does, hex and lowercase, over UTF-8 bytes', async () => {
    const text = '{"prompt":"cafe - ok"}';
    expect(await sha256Hex(text)).toBe(createHash('sha256').update(text, 'utf8').digest('hex'));
  });

  it('builds signed headers with Bearer token when a session is active and omits Authorization when signed out', async () => {
    const body = '{"action":"generateContent"}';
    const signedInHeaders = await buildAiProxyHeaders(body);
    expect(signedInHeaders).toEqual({
      'Content-Type': 'application/json',
      'x-amz-content-sha256': createHash('sha256').update(body, 'utf8').digest('hex'),
      Authorization: 'Bearer jwt-123',
    });

    authMocks.accessToken = null;
    const signedOutHeaders = await buildAiProxyHeaders(body);
    expect(signedOutHeaders.Authorization).toBeUndefined();
  });

  it('POSTs to /api/ai with session JWT and x-amz-content-sha256 of the exact body', async () => {
    const fetchMock = vi.fn(async () => new Response('{}', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    await fetchAiProxyJson({ action: 'generateContent', payload: { tier: 'LOW_LATENCY' } });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    const body = init.body as string;
    expect(url).toBe('/api/ai');
    expect(init.method).toBe('POST');
    expect(JSON.parse(body)).toEqual({
      action: 'generateContent',
      payload: { tier: 'LOW_LATENCY' },
    });
    expect(headers.Authorization).toBe('Bearer jwt-123');
    expect(headers['Content-Type']).toBe('application/json');
    expect(headers['x-amz-content-sha256']).toBe(
      createHash('sha256').update(body, 'utf8').digest('hex'),
    );
  });
});
