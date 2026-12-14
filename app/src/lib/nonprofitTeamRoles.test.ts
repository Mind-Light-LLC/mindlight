import { describe, expect, it } from 'vitest';
import {
  canManageNonprofitOrganizationSettings,
  isDashboardLeadershipRole,
} from './nonprofitTeamRoles';

describe('canManageNonprofitOrganizationSettings', () => {
  it('returns false without a user id', () => {
    expect(
      canManageNonprofitOrganizationSettings({
        userId: null,
        userType: 'platform_admin',
        nonprofitOwnerId: null,
        teamRole: null,
      }),
    ).toBe(false);
  });

  it('allows platform admins', () => {
    expect(
      canManageNonprofitOrganizationSettings({
        userId: 'u1',
        userType: 'platform_admin',
        nonprofitOwnerId: 'other',
        teamRole: 'staff',
      }),
    ).toBe(true);
  });

  it('allows the nonprofit creator when ids match', () => {
    expect(
      canManageNonprofitOrganizationSettings({
        userId: 'u1',
        userType: 'nonprofit_user',
        nonprofitOwnerId: 'u1',
        teamRole: 'staff',
      }),
    ).toBe(true);
  });

  it('allows leadership team roles', () => {
    expect(
      canManageNonprofitOrganizationSettings({
        userId: 'u1',
        userType: 'nonprofit_user',
        nonprofitOwnerId: 'other',
        teamRole: 'founder',
      }),
    ).toBe(true);
    expect(isDashboardLeadershipRole('admin')).toBe(true);
  });

  it('denies non-leadership staff', () => {
    expect(
      canManageNonprofitOrganizationSettings({
        userId: 'u1',
        userType: 'nonprofit_user',
        nonprofitOwnerId: 'other',
        teamRole: 'staff',
      }),
    ).toBe(false);
  });
});
