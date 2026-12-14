import { describe, expect, it } from 'vitest';

import {
  canAssignTeamRole,
  canManageTeamMemberAccess,
  getAssignableRoles,
  getProtectedRoleReason,
} from './constants';

describe('team settings access rules', () => {
  it('allows admins to manage staff access', () => {
    expect(
      canManageTeamMemberAccess({
        actorRole: 'admin',
        targetRole: 'staff',
        isSelf: false,
      }),
    ).toBe(true);
  });

  it('blocks users from changing their own access', () => {
    expect(
      canManageTeamMemberAccess({
        actorRole: 'staff',
        targetRole: 'staff',
        isSelf: true,
      }),
    ).toBe(false);

    expect(
      getProtectedRoleReason({
        actorRole: 'staff',
        targetRole: 'staff',
        isSelf: true,
      }),
    ).toBe('You cannot change your own access');
  });

  it('blocks peer admins from changing each other', () => {
    expect(
      canManageTeamMemberAccess({
        actorRole: 'admin',
        targetRole: 'admin',
        isSelf: false,
      }),
    ).toBe(false);

    expect(
      getProtectedRoleReason({
        actorRole: 'admin',
        targetRole: 'admin',
        isSelf: false,
      }),
    ).toBe("Administrators cannot change each other's access");
  });

  it('allows executive directors to assign admins while still blocking owner transfer', () => {
    expect(canAssignTeamRole('executive_director', 'admin')).toBe(true);
    expect(canAssignTeamRole('executive_director', 'owner')).toBe(false);
  });

  it('only exposes lower-tier invite roles for admins', () => {
    expect(getAssignableRoles('admin').map((role) => role.value)).toEqual([
      'manager',
      'staff',
      'volunteer',
      'intern',
    ]);
  });
});
