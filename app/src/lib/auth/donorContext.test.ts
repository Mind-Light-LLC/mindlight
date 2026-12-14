import { describe, expect, it } from 'vitest';
import {
  profileGrantsDonorContext,
  resolveDonorContextState,
  resolveNonDonorRedirect,
} from './donorContext';

const donorUser = { id: 'user-1' };

describe('profileGrantsDonorContext', () => {
  it('grants for user_type donor', () => {
    expect(profileGrantsDonorContext({ user_type: 'donor' })).toBe(true);
  });

  it('grants for account_intent donor regardless of user_type', () => {
    expect(profileGrantsDonorContext({ user_type: 'volunteer', account_intent: 'donor' })).toBe(
      true,
    );
  });

  it('does not grant for nonprofit admins, volunteers, or platform admins', () => {
    expect(profileGrantsDonorContext({ user_type: 'nonprofit_admin' })).toBe(false);
    expect(profileGrantsDonorContext({ user_type: 'volunteer' })).toBe(false);
    expect(profileGrantsDonorContext({ user_type: 'platform_admin' })).toBe(false);
  });

  it('does not grant for funder intent only or a null profile', () => {
    expect(
      profileGrantsDonorContext({ user_type: 'nonprofit_admin', account_intent: 'funder' }),
    ).toBe(false);
    expect(profileGrantsDonorContext(null)).toBe(false);
  });
});

describe('resolveDonorContextState', () => {
  it('is donor on profile grant without any probe result', () => {
    expect(
      resolveDonorContextState({
        user: donorUser,
        profile: { user_type: 'donor' },
        hasCompletedDonation: null,
      }),
    ).toBe('donor');
  });

  it('is donor when the probe found a completed donation', () => {
    expect(
      resolveDonorContextState({
        user: donorUser,
        profile: { user_type: 'nonprofit_admin' },
        hasCompletedDonation: true,
      }),
    ).toBe('donor');
  });

  it('is unknown while the probe has not resolved', () => {
    expect(
      resolveDonorContextState({
        user: donorUser,
        profile: { user_type: 'nonprofit_admin' },
        hasCompletedDonation: null,
      }),
    ).toBe('unknown');
  });

  it('is none when the probe found nothing', () => {
    expect(
      resolveDonorContextState({
        user: donorUser,
        profile: { user_type: 'nonprofit_admin' },
        hasCompletedDonation: false,
      }),
    ).toBe('none');
  });

  it('is none without a user', () => {
    expect(
      resolveDonorContextState({
        user: null,
        profile: { user_type: 'donor' },
        hasCompletedDonation: true,
      }),
    ).toBe('none');
  });
});

describe('resolveNonDonorRedirect', () => {
  it('sends workspace members to their dashboard (workspaceAccess path)', () => {
    expect(
      resolveNonDonorRedirect({
        user_type: 'nonprofit_admin',
        workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-9' },
      }),
    ).toBe('/dashboard/np-9');
  });

  it('sends legacy nonprofit_id members to their dashboard', () => {
    expect(resolveNonDonorRedirect({ user_type: 'nonprofit_admin', nonprofit_id: 'np-3' })).toBe(
      '/dashboard/np-3',
    );
  });

  it('sends everyone else to the map', () => {
    expect(resolveNonDonorRedirect({ user_type: 'donor' })).toBe('/map');
    expect(resolveNonDonorRedirect(null)).toBe('/map');
  });
});
