import { describe, expect, it, vi } from 'vitest';
import {
  finishCreateAccountProvisioning,
  waitForCreateAccountDashboardReadiness,
} from './createAccountProvisioning';

describe('createAccountProvisioning', () => {
  it('fails fast when workspace linking is rejected', async () => {
    const linkExistingNonprofit = vi.fn().mockResolvedValue({
      data: null,
      error: new Error('Unauthorized'),
    });
    const result = await finishCreateAccountProvisioning({
      claimantEmail: 'team@example.org',
      claimantId: 'user-1',
      fetchProfile: vi.fn(),
      fullName: 'Jane Doe',
      linkExistingNonprofit,
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness: vi.fn(),
    });

    expect(result).toEqual({
      message: 'Unauthorized',
      ok: false,
    });
    expect(linkExistingNonprofit).toHaveBeenCalledWith(
      expect.objectContaining({ nonprofitId: 'np-1' }),
      { accessToken: null },
    );
  });

  it('skips readiness edge calls when profile already links immediately after provisioning', async () => {
    const linkExistingNonprofit = vi.fn().mockResolvedValue({
      data: {
        success: true,
        nonprofitId: 'np-1',
        dashboardPath: '/dashboard/np-1',
      },
      error: null,
    });
    const verifyDashboardReadiness = vi.fn().mockResolvedValue({
      data: { dashboardPath: '/dashboard/np-1', ready: true },
      error: null,
    });
    const result = await finishCreateAccountProvisioning({
      accessToken: 'jwt-abc',
      claimantEmail: 'team@example.org',
      claimantId: 'user-1',
      fetchProfile: vi
        .fn()
        .mockResolvedValue({ nonprofit_id: 'np-1', user_type: 'nonprofit_admin' }),
      fullName: 'Jane Doe',
      linkExistingNonprofit,
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness,
    });

    expect(result.ok).toBe(true);
    expect(linkExistingNonprofit).toHaveBeenCalledWith(expect.any(Object), {
      accessToken: 'jwt-abc',
    });
    expect(verifyDashboardReadiness).not.toHaveBeenCalled();
  });

  it('does not treat nonprofit_id alone as linked while user_type has not propagated', async () => {
    // The backend writes the workspace link before it flips profiles.user_type.
    // A profile caught in that window would be resolved as 'donor' by
    // dashboardAccess and dead-ended at /no-workspace, so the shortcut must
    // defer to the server readiness check instead of navigating on it.
    const noopSleep = vi.fn().mockResolvedValue(undefined);
    const linkExistingNonprofit = vi.fn().mockResolvedValue({
      data: {
        success: true,
        nonprofitId: 'np-1',
        dashboardPath: '/dashboard/np-1',
      },
      error: null,
    });
    const fetchProfile = vi.fn().mockResolvedValue({ nonprofit_id: 'np-1' });
    const verifyDashboardReadiness = vi.fn().mockResolvedValue({
      data: { dashboardPath: '/dashboard/np-1', ready: true },
      error: null,
    });

    const result = await finishCreateAccountProvisioning({
      accessToken: 'jwt-race',
      claimantEmail: 'team@example.org',
      claimantId: 'user-race',
      fetchProfile,
      fullName: 'Jane Doe',
      linkExistingNonprofit,
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness,
      sleep: noopSleep,
      profileMatchMaxAttempts: 3,
    });

    expect(result.ok).toBe(true);
    expect(verifyDashboardReadiness).toHaveBeenCalledWith(expect.any(Object), {
      accessToken: 'jwt-race',
      timeoutMs: expect.any(Number),
    });
  });

  it('skips readiness edge calls once user_type catches up on a later poll', async () => {
    const noopSleep = vi.fn().mockResolvedValue(undefined);
    const linkExistingNonprofit = vi.fn().mockResolvedValue({
      data: {
        success: true,
        nonprofitId: 'np-1',
        dashboardPath: '/dashboard/np-1',
      },
      error: null,
    });
    const fetchProfile = vi
      .fn()
      .mockResolvedValueOnce({ nonprofit_id: 'np-1' })
      .mockResolvedValue({ nonprofit_id: 'np-1', user_type: 'nonprofit_admin' });
    const verifyDashboardReadiness = vi.fn();

    const result = await finishCreateAccountProvisioning({
      accessToken: 'jwt-late',
      claimantEmail: 'team@example.org',
      claimantId: 'user-late',
      fetchProfile,
      fullName: 'Jane Doe',
      linkExistingNonprofit,
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness,
      sleep: noopSleep,
      profileMatchMaxAttempts: 3,
    });

    expect(result.ok).toBe(true);
    expect(fetchProfile).toHaveBeenCalledTimes(2);
    expect(verifyDashboardReadiness).not.toHaveBeenCalled();
  });

  it('falls back to readiness edge checks when nonprofit_id is still missing after polling', async () => {
    const noopSleep = vi.fn().mockResolvedValue(undefined);
    const linkExistingNonprofit = vi.fn().mockResolvedValue({
      data: {
        success: true,
        nonprofitId: 'np-slow',
        dashboardPath: '/dashboard/np-slow',
      },
      error: null,
    });

    const fetchProfile = vi.fn().mockResolvedValue({ nonprofit_id: null });

    const verifyDashboardReadiness = vi.fn().mockResolvedValue({
      data: { dashboardPath: '/dashboard/np-slow', ready: true },
      error: null,
    });

    const result = await finishCreateAccountProvisioning({
      accessToken: 'jwt-def',
      claimantEmail: 'team@example.org',
      claimantId: 'user-slow',
      fetchProfile,
      fullName: 'Jane Doe',
      linkExistingNonprofit,
      nonprofitId: 'np-slow',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness,
      sleep: noopSleep,
      profileMatchMaxAttempts: 4,
    });

    expect(result.ok).toBe(true);
    expect(linkExistingNonprofit).toHaveBeenCalledWith(expect.any(Object), {
      accessToken: 'jwt-def',
    });
    expect(verifyDashboardReadiness).toHaveBeenCalledWith(expect.any(Object), {
      accessToken: 'jwt-def',
      timeoutMs: expect.any(Number),
    });
  });

  it('returns a claimBlocked context when workspace is already claimed', async () => {
    const result = await finishCreateAccountProvisioning({
      claimantEmail: 'whitneyv@gostars.org',
      claimantId: 'user-whitney',
      fetchProfile: vi.fn(),
      fullName: 'Whitney Valdez',
      linkExistingNonprofit: vi.fn().mockResolvedValue({
        data: {
          success: false,
          code: 'already_claimed',
          message: 'This organization already has an administrator.',
          nonprofitId: 'np-stars',
          nonprofitName: 'Stars',
          currentOwner: {
            id: 'user-matu',
            email: 'matut@gostars.org',
            firstName: 'Matu',
            fullName: 'Matu T',
            role: 'owner',
          },
        },
        error: null,
      }),
      nonprofitId: 'np-stars',
      positionTitle: 'Development Officer',
      verifyDashboardReadiness: vi.fn(),
    });

    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.claimBlocked).toEqual({
        kind: 'already_claimed',
        nonprofitId: 'np-stars',
        nonprofitName: 'Stars',
        currentOwner: {
          id: 'user-matu',
          email: 'matut@gostars.org',
          firstName: 'Matu',
          fullName: 'Matu T',
          role: 'owner',
        },
      });
    }
  });

  it('returns the backend checkpoint detail when readiness never completes', async () => {
    const verifyDashboardReadiness = vi.fn().mockResolvedValue({
      data: {
        blockingReason: 'identity_not_ready',
        checkpoints: {
          dashboard_identity: {
            detail: 'The claimant is currently resolved as donor for no nonprofit.',
            status: 'pending',
          },
        },
        ready: false,
      },
      error: null,
    });

    const result = await waitForCreateAccountDashboardReadiness({
      claimantEmail: 'team@example.org',
      claimantId: 'user-1',
      fetchProfile: vi.fn().mockResolvedValue(null),
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      sleep: vi.fn().mockResolvedValue(undefined),
      verifyDashboardReadiness,
    });

    expect(result).toEqual({
      dashboardPath: '/dashboard/np-1',
      message: 'The claimant is currently resolved as donor for no nonprofit.',
      ready: false,
    });
    expect(verifyDashboardReadiness).toHaveBeenCalledTimes(8);
  });

  it('waits until dashboard readiness is green before navigating', async () => {
    const verifyDashboardReadiness = vi
      .fn()
      .mockResolvedValueOnce({
        data: {
          checkpoints: {
            dashboard_identity: {
              detail: 'Still wiring the nonprofit dashboard identity.',
              status: 'pending',
            },
          },
          ready: false,
        },
        error: null,
      })
      .mockResolvedValueOnce({
        data: {
          dashboardPath: '/dashboard/np-1',
          ready: true,
        },
        error: null,
      });

    const readiness = await waitForCreateAccountDashboardReadiness({
      claimantEmail: 'team@example.org',
      claimantId: 'user-1',
      fetchProfile: vi.fn().mockResolvedValue({ nonprofit_id: 'np-1' }),
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      sleep: vi.fn().mockResolvedValue(undefined),
      verifyDashboardReadiness,
    });

    expect(readiness).toEqual({
      dashboardPath: '/dashboard/np-1',
      ready: true,
    });
    expect(verifyDashboardReadiness).toHaveBeenCalledTimes(2);
  });

  // Structured refusals surface AFTER the email OTP is consumed, so the UI
  // needs the code to render a terminal panel instead of bouncing the user to
  // an emptied form (the 2026-08-24 walkthrough's re-send-codes-forever loop).
  it('carries the server refusal code on a purposeful provisioning refusal', async () => {
    const createAccountProvisionFromEin = vi.fn().mockResolvedValue({
      data: {
        success: false,
        code: 'no_public_website',
        message:
          'We could not confirm a public website for this EIN, so we cannot verify your work email automatically.',
      },
      error: null,
    });

    const result = await finishCreateAccountProvisioning({
      claimantEmail: 'founder@tinyorg.example',
      claimantId: 'user-tiny',
      fetchProfile: vi.fn(),
      fullName: 'Ana Founder',
      positionTitle: 'Executive Director',
      provisionFromEin: {
        ein: '12-3456789',
        workEmail: 'founder@tinyorg.example',
        organizationName: 'Tiny Org',
      },
      createAccountProvisionFromEin,
      verifyDashboardReadiness: vi.fn(),
    });

    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.refusal).toEqual({
        code: 'no_public_website',
        message:
          'We could not confirm a public website for this EIN, so we cannot verify your work email automatically.',
      });
      expect(result.claimBlocked).toBeUndefined();
    }
  });

  it('carries no refusal when the failure has no server code', async () => {
    const result = await finishCreateAccountProvisioning({
      claimantEmail: 'team@example.org',
      claimantId: 'user-1',
      fetchProfile: vi.fn(),
      fullName: 'Jane Doe',
      linkExistingNonprofit: vi.fn().mockResolvedValue({
        data: { success: false, message: 'Something did not finish.' },
        error: null,
      }),
      nonprofitId: 'np-1',
      positionTitle: 'Executive Director',
      verifyDashboardReadiness: vi.fn(),
    });

    expect(result.ok).toBe(false);
    if (result.ok === false) {
      expect(result.refusal).toBeUndefined();
      expect(result.message).toBe('Something did not finish.');
    }
  });
});
