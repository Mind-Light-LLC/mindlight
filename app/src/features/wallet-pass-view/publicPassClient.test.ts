import { describe, expect, it, vi } from 'vitest';
import { fetchPublicWalletPass } from './publicPassClient';

describe('fetchPublicWalletPass', () => {
  it('rejects malformed pass serials before making a network call', async () => {
    const spy = vi.fn();
    const res = await fetchPublicWalletPass(
      'bad serial/../../x',
      undefined,
      spy as unknown as typeof fetch,
    );
    expect(res).toEqual({ kind: 'not_found' });
    expect(spy).not.toHaveBeenCalled();
  });

  it('parses a 200 sanitized pass payload cleanly', async () => {
    const fakeFetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          ok: true,
          serial: 'mlp_slfhc_01',
          platform: 'apple',
          status: 'active',
          organizationName: 'San Lorenzo Family Help Center',
          holderName: 'Maria G.',
          incomeBand: 'Low Income',
          householdSize: 3,
          programs: ['Mobile Pantry'],
          goodThrough: '2027-06-30',
          opaquePassToken: '0123456789abcdef',
          applePkpassConfigured: true,
        }),
        { status: 200 },
      ),
    ) as unknown as typeof fetch;

    const res = await fetchPublicWalletPass('mlp_slfhc_01', undefined, fakeFetch);
    expect(res.kind).toBe('loaded');
    if (res.kind === 'loaded') {
      expect(res.pass.holderName).toBe('Maria G.');
      expect(res.pass.applePkpassConfigured).toBe(true);
    }
  });

  it('maps HTTP 403 to confidential and HTTP 404 to not_found', async () => {
    const confFetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 403 })) as unknown as typeof fetch;
    const missingFetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 404 })) as unknown as typeof fetch;
    expect(await fetchPublicWalletPass('mlp_conf_01', undefined, confFetch)).toEqual({
      kind: 'confidential',
    });
    expect(await fetchPublicWalletPass('mlp_miss_01', undefined, missingFetch)).toEqual({
      kind: 'not_found',
    });
  });

  it('returns error outcome on HTTP 500 or network failure', async () => {
    const errFetch = vi
      .fn()
      .mockResolvedValue(new Response('{}', { status: 502 })) as unknown as typeof fetch;
    const netFail = vi.fn().mockRejectedValue(new Error('offline')) as unknown as typeof fetch;
    const r1 = await fetchPublicWalletPass('mlp_err_01', undefined, errFetch);
    const r2 = await fetchPublicWalletPass('mlp_err_02', undefined, netFail);
    expect(r1.kind).toBe('error');
    expect(r2.kind).toBe('error');
  });
});
