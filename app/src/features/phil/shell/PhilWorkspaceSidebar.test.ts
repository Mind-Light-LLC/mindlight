import { describe, expect, it } from 'vitest';
import { WORKSPACE_NAV_PILLS } from './navigation';
import { getItemState } from './PhilWorkspaceSidebar';

const ADMIN_CONTEXT = {
  allowedTabs: null,
  isAdmin: true,
  isDemo: false,
  isVideoClient: false,
  meetsTierRequirement: () => false,
  profileUserType: 'nonprofit_admin',
  userCapabilities: [],
  userEmail: 'test@example.com',
};

describe('getItemState', () => {
  it('keeps config-hidden navigation hidden for admins and test users', () => {
    // Campaigns was the specimen until the 2026-10-27 reshape unhid it; the
    // Phil pill is config-hidden now.
    const phil = WORKSPACE_NAV_PILLS.find((item) => item.id === 'phil');

    expect(getItemState(phil!, ADMIN_CONTEXT, true)).toEqual({
      visible: false,
      locked: false,
      badge: null,
    });
  });
});
