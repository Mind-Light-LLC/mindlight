import { beforeEach, describe, expect, it, vi } from 'vitest';

const bootstrapMock = vi.fn();

vi.mock('@api', async () => {
  const actual = await vi.importActual<typeof import('@api')>('@api');
  return {
    ...actual,
    bootstrapMissionLedger: (...args: unknown[]) => bootstrapMock(...args),
  };
});

import {
  resetMissionLedgerBootstrapGuard,
  startMissionLedgerBootstrap,
} from './startMissionLedgerBootstrap';

/** Let the fire-and-forget promise chain settle. */
const settle = () => new Promise((r) => setTimeout(r, 0));

describe('startMissionLedgerBootstrap', () => {
  beforeEach(() => {
    bootstrapMock.mockReset();
    bootstrapMock.mockResolvedValue({ data: { ok: true, pillarsCount: 3 }, error: null });
    resetMissionLedgerBootstrapGuard();
  });

  it('fires the bootstrap with the org, the explicit token, and the signup website', async () => {
    startMissionLedgerBootstrap({
      nonprofitId: 'org-1',
      accessToken: 'jwt-123',
      websiteUrl: 'https://example.org',
      ein: '12-3456789',
    });
    await settle();

    expect(bootstrapMock).toHaveBeenCalledTimes(1);
    expect(bootstrapMock).toHaveBeenCalledWith('org-1', {
      accessToken: 'jwt-123',
      websiteUrl: 'https://example.org',
      ein: '12-3456789',
    });
  });

  it('returns synchronously so signup never waits on the crawl', () => {
    let resolveIt: (v: unknown) => void = () => {};
    bootstrapMock.mockReturnValue(
      new Promise((resolve) => {
        resolveIt = resolve;
      }),
    );

    const returned = startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });

    // The call is still in flight and the helper has already handed control back.
    expect(returned).toBeUndefined();
    resolveIt({ data: null, error: null });
  });

  it('does not fire twice for the same org, so one org never gets two sets of pillars', async () => {
    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });
    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });
    await settle();
    expect(bootstrapMock).toHaveBeenCalledTimes(1);
  });

  it('still fires for a different org', async () => {
    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });
    startMissionLedgerBootstrap({ nonprofitId: 'org-2', accessToken: 't' });
    await settle();
    expect(bootstrapMock).toHaveBeenCalledTimes(2);
  });

  it('releases the guard on failure so a retry can compose the starter', async () => {
    bootstrapMock.mockResolvedValueOnce({ data: null, error: new Error('crawl timed out') });
    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });
    await settle();

    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' });
    await settle();
    expect(bootstrapMock).toHaveBeenCalledTimes(2);
  });

  it('swallows a rejected call rather than breaking the signup chain', async () => {
    bootstrapMock.mockRejectedValueOnce(new Error('transport blew up'));
    expect(() =>
      startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: 't' }),
    ).not.toThrow();
    await settle();
  });

  it('is a no-op without an org id', async () => {
    startMissionLedgerBootstrap({ nonprofitId: '', accessToken: 't' });
    startMissionLedgerBootstrap({ nonprofitId: null, accessToken: 't' });
    await settle();
    expect(bootstrapMock).not.toHaveBeenCalled();
  });

  it('omits website and ein when the signup form had neither', async () => {
    startMissionLedgerBootstrap({ nonprofitId: 'org-1', accessToken: null, websiteUrl: '  ' });
    await settle();
    expect(bootstrapMock).toHaveBeenCalledWith('org-1', { accessToken: null });
  });
});
