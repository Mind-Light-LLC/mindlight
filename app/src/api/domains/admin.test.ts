import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Mock } from 'vitest';
import { adminApi } from './admin';

vi.mock('../client', () => ({
  default: {
    delete: vi.fn(),
    invoke: vi.fn(),
    create: vi.fn(),
    insert: vi.fn(),
    update: vi.fn(),
    batch: vi.fn(),
    supabase: {
      from: vi.fn(() => ({
        select: vi.fn(() => ({
          order: vi.fn(() => Promise.resolve({ data: [] })),
          eq: vi.fn(() => Promise.resolve({ data: 0 })),
        })),
      })),
    },
  },
}));

import originalApi from '@api/client';

type MockedClient = {
  delete: Mock;
  invoke: Mock;
  create: Mock;
  insert: Mock;
  update: Mock;
  batch: Mock;
};

const api = originalApi as unknown as MockedClient;

describe('adminApi', () => {
  beforeEach(() => vi.clearAllMocks());

  it('deleteNonprofit calls api.delete', async () => {
    api.delete.mockResolvedValueOnce({ error: null });
    await adminApi.deleteNonprofit('np-1');
    expect(api.delete).toHaveBeenCalledWith('nonprofits', 'np-1');
  });

  it('submitClaim invokes nonprofit-api with submit-claim action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.submitClaim({ nonprofitId: 'np-1', userId: 'u1' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'submit-claim',
      nonprofitId: 'np-1',
      userId: 'u1',
    });
  });

  it('submitJoinRequest invokes nonprofit-api with submit-join-request action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.submitJoinRequest({ nonprofitId: 'np-1', userId: 'u1' });
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      { action: 'submit-join-request', nonprofitId: 'np-1', userId: 'u1' },
      { accessToken: null },
    );
  });

  it('submitJoinRequest forwards an explicit accessToken for the post-signup window', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.submitJoinRequest({ nonprofitId: 'np-1' }, { accessToken: 'jwt-abc' });
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      { action: 'submit-join-request', nonprofitId: 'np-1' },
      { accessToken: 'jwt-abc' },
    );
  });

  it('previewClaimAffiliation invokes nonprofit-api with preview-claim-affiliation action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.previewClaimAffiliation({ nonprofitId: 'np-1', claimantEmail: 'team@np.org' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'preview-claim-affiliation',
      nonprofitId: 'np-1',
      claimantEmail: 'team@np.org',
    });
  });

  it('createAccountProvisionFromEin invokes nonprofit-api with create-account-provision-from-ein action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.createAccountProvisionFromEin({
      ein: '12-3456789',
      workEmail: 'team@np.org',
      organizationName: 'Open Org',
      fullName: 'Jane Doe',
      positionTitle: 'Executive Director',
    });
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      {
        action: 'create-account-provision-from-ein',
        ein: '12-3456789',
        workEmail: 'team@np.org',
        organizationName: 'Open Org',
        fullName: 'Jane Doe',
        positionTitle: 'Executive Director',
      },
      { accessToken: null },
    );
  });

  it('createAccountProvisionFromEin forwards global allowUnregistered and registry metadata fields', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.createAccountProvisionFromEin(
      {
        ein: '',
        allowUnregistered: true,
        country: 'KE',
        city: 'Nairobi',
        state: 'Nairobi County',
        description: 'Community health organization',
        logoUrl: 'https://example.org/logo.png',
        workEmail: 'wanjiku@example.org',
        organizationName: 'Nairobi Health Trust',
        fullName: 'Wanjiku Mwangi',
        positionTitle: 'Founder',
      },
      { accessToken: 'jwt-ke' },
    );
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      {
        action: 'create-account-provision-from-ein',
        ein: '',
        allowUnregistered: true,
        country: 'KE',
        city: 'Nairobi',
        state: 'Nairobi County',
        description: 'Community health organization',
        logoUrl: 'https://example.org/logo.png',
        workEmail: 'wanjiku@example.org',
        organizationName: 'Nairobi Health Trust',
        fullName: 'Wanjiku Mwangi',
        positionTitle: 'Founder',
      },
      { accessToken: 'jwt-ke' },
    );
  });

  it('createAccountProvisionFromEin forwards explicit accessToken to api.invoke', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.createAccountProvisionFromEin(
      {
        ein: '12-3456789',
        workEmail: 'team@np.org',
        organizationName: 'Open Org',
        fullName: 'Jane Doe',
        positionTitle: 'Executive Director',
      },
      { accessToken: 'jwt-abc' },
    );
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      expect.objectContaining({ action: 'create-account-provision-from-ein' }),
      { accessToken: 'jwt-abc' },
    );
  });

  it('linkCreateAccountExistingNonprofit forwards explicit accessToken to api.invoke', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.linkCreateAccountExistingNonprofit(
      {
        nonprofitId: 'np-1',
        positionTitle: 'Executive Director',
        fullName: 'Jane Doe',
      },
      { accessToken: 'jwt-xyz' },
    );
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      expect.objectContaining({ action: 'create-account-link-existing-nonprofit' }),
      { accessToken: 'jwt-xyz' },
    );
  });

  it('resolveJoinInvite invokes nonprofit-api with resolve-join-invite action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.resolveJoinInvite({ token: 'invite-token' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'resolve-join-invite',
      token: 'invite-token',
    });
  });

  it('refreshClaimStatus invokes nonprofit-api with refresh-claim-status action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.refreshClaimStatus({ claimId: 'claim-1', claimantId: 'u1' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'refresh-claim-status',
      claimId: 'claim-1',
      claimantId: 'u1',
    });
  });

  it('reviewClaim invokes nonprofit-api with review-claim action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.reviewClaim({ claimId: 'claim-1', reviewDecision: 'approved' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'review-claim',
      claimId: 'claim-1',
      reviewDecision: 'approved',
    });
  });

  it('acceptJoinInvite invokes nonprofit-api with accept-join-invite action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.acceptJoinInvite({ token: 'invite-token', claimantId: 'u1' });
    expect(api.invoke).toHaveBeenCalledWith('nonprofit-api', {
      action: 'accept-join-invite',
      token: 'invite-token',
      claimantId: 'u1',
    });
  });

  it('verifyDashboardReadiness invokes nonprofit-api with verify-dashboard-readiness action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.verifyDashboardReadiness({ claimantId: 'u1', nonprofitId: 'np-1' });
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      {
        action: 'verify-dashboard-readiness',
        claimantId: 'u1',
        nonprofitId: 'np-1',
      },
      { accessToken: null },
    );
  });

  it('syncClaimProvisioning invokes nonprofit-api with sync-claim-provisioning action', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.syncClaimProvisioning({ nonprofitId: 'np-1', claimantEmail: 'team@np.org' });
    expect(api.invoke).toHaveBeenCalledWith(
      'nonprofit-api',
      {
        action: 'sync-claim-provisioning',
        nonprofitId: 'np-1',
        claimantEmail: 'team@np.org',
      },
      { accessToken: null },
    );
  });

  it('forcePasswordReset invokes admin-force-password', async () => {
    api.invoke.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.forcePasswordReset({ userId: 'u1', password: 'temp-pass-1' });
    expect(api.invoke).toHaveBeenCalledWith('admin-force-password', {
      userId: 'u1',
      password: 'temp-pass-1',
    });
  });

  it('createClaim calls api.create on nonprofit_claims', async () => {
    api.create.mockResolvedValueOnce({ data: { id: 'c1' }, error: null });
    await adminApi.createClaim({ user_id: 'u1', nonprofit_id: 'np-1' });
    expect(api.create).toHaveBeenCalledWith('nonprofit_claims', {
      user_id: 'u1',
      nonprofit_id: 'np-1',
    });
  });

  it('createProtocolRequest inserts into protocol_requests', async () => {
    api.insert.mockResolvedValueOnce({ data: {}, error: null });
    await adminApi.createProtocolRequest({ type: 'feature', description: 'Need X' });
    expect(api.insert).toHaveBeenCalledWith('protocol_requests', {
      type: 'feature',
      description: 'Need X',
    });
  });

  it('updateOnboardingLead calls api.update', async () => {
    api.update.mockResolvedValueOnce({ error: null });
    await adminApi.updateOnboardingLead('lead-1', { status: 'contacted' });
    expect(api.update).toHaveBeenCalledWith('onboarding_leads', 'lead-1', { status: 'contacted' });
  });

  it('createOnboardingLead calls api.create', async () => {
    api.create.mockResolvedValueOnce({ data: { id: 'lead-2' }, error: null });
    await adminApi.createOnboardingLead({ name: 'New Lead', email: 'lead@test.com' });
    expect(api.create).toHaveBeenCalledWith('onboarding_leads', {
      name: 'New Lead',
      email: 'lead@test.com',
    });
  });
});
