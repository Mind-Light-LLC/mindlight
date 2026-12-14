import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  getUser: vi.fn(),
  list: vi.fn(),
  upsert: vi.fn(),
  updateWhere: vi.fn(),
}));

vi.mock('../client', () => ({
  api: {
    supabase: { auth: { getUser: h.getUser } },
    list: h.list,
    upsert: h.upsert,
    updateWhere: h.updateWhere,
  },
}));

import { onboardingRecoveryApi } from './onboardingRecovery';

describe('onboardingRecoveryApi', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    h.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } } });
    h.upsert.mockResolvedValue({ data: { id: 'run-1' }, error: null });
    h.updateWhere.mockResolvedValue({ error: null });
    h.list.mockResolvedValue({ data: [], error: null });
  });

  it('binds a recovery upsert to the authenticated user and a 30-day expiry', async () => {
    const before = Date.now() + 29 * 24 * 60 * 60 * 1_000;
    const result = await onboardingRecoveryApi.saveRun({
      stage: 'provisioning',
      nonprofitId: 'np-1',
      payload: { organizationName: 'Helping Hands' },
    });

    expect(result).toEqual({ ok: true });
    expect(h.upsert).toHaveBeenCalledWith(
      'onboarding_runs',
      expect.objectContaining({
        user_id: 'user-1',
        stage: 'provisioning',
        nonprofit_id: 'np-1',
        completed_at: null,
      }),
      { onConflict: 'user_id' },
    );
    const payload = h.upsert.mock.calls[0][1] as { expires_at: string };
    expect(Date.parse(payload.expires_at)).toBeGreaterThan(before);
  });

  it('does not write a recovery row without an authenticated principal', async () => {
    h.getUser.mockResolvedValue({ data: { user: null } });

    await expect(
      onboardingRecoveryApi.saveRun({ stage: 'provisioning', payload: {} }),
    ).resolves.toEqual({ ok: false, error: 'no session' });
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it('does not read recovery rows without an authenticated principal', async () => {
    h.getUser.mockResolvedValue({ data: { user: null } });

    await expect(onboardingRecoveryApi.loadActiveRun()).resolves.toEqual({
      data: null,
      error: null,
    });
    expect(h.list).not.toHaveBeenCalled();
  });

  it('reads only the newest active receipt exposed by RLS', async () => {
    h.list.mockResolvedValue({
      data: [{ id: 'receipt-1', decision: 'rejected' }],
      error: null,
    });

    const result = await onboardingRecoveryApi.latestReceipt('np-1');

    expect(result.data).toEqual(expect.objectContaining({ id: 'receipt-1' }));
    expect(h.list).toHaveBeenCalledWith(
      'onboarding_approval_receipts',
      { nonprofit_id: 'np-1' },
      expect.objectContaining({ orderBy: 'decided_at', ascending: false, limit: 1 }),
    );
  });
});
