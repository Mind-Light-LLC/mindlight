import { describe, expect, it } from 'vitest';
import {
  buildWorkspaceContextEntries,
  initialsFromLabel,
  resolveWorkspaceNonprofitId,
} from './workspaceContexts';

const workspaceProfile = {
  user_type: 'nonprofit_admin',
  workspaceAccess: { accessState: 'active_admin', nonprofitId: 'np-7' },
};

describe('initialsFromLabel', () => {
  it('takes the first letters of the first two words', () => {
    expect(initialsFromLabel('Personal giving')).toBe('PG');
    expect(initialsFromLabel('Mind Light Test Nonprofit')).toBe('ML');
  });

  it('uses a single letter for one-word labels', () => {
    expect(initialsFromLabel('Acme')).toBe('A');
  });

  it('never returns empty', () => {
    expect(initialsFromLabel('   ')).toBe('?');
  });
});

describe('resolveWorkspaceNonprofitId', () => {
  it('returns the workspaceAccess nonprofit id', () => {
    expect(resolveWorkspaceNonprofitId(workspaceProfile)).toBe('np-7');
  });

  it('falls back to legacy nonprofit_id when dashboard-eligible', () => {
    expect(
      resolveWorkspaceNonprofitId({ user_type: 'nonprofit_admin', nonprofit_id: 'np-2' }),
    ).toBe('np-2');
  });

  it('returns null without a workspace', () => {
    expect(resolveWorkspaceNonprofitId({ user_type: 'donor' })).toBeNull();
    expect(resolveWorkspaceNonprofitId(null)).toBeNull();
  });
});

describe('buildWorkspaceContextEntries', () => {
  it('returns only personal giving for a donor without a workspace', () => {
    const entries = buildWorkspaceContextEntries({
      hasDonorContext: true,
      profile: { user_type: 'donor' },
      nonprofitName: null,
    });
    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      id: 'personal-giving',
      kind: 'personal-giving',
      label: 'Personal giving',
      href: '/giving',
      initials: 'PG',
    });
  });

  it('adds the nonprofit entry with the org name and dashboard href', () => {
    const entries = buildWorkspaceContextEntries({
      hasDonorContext: true,
      profile: workspaceProfile,
      nonprofitName: 'River Cleanup Fund',
    });
    expect(entries).toHaveLength(2);
    expect(entries[1]).toMatchObject({
      id: 'nonprofit:np-7',
      kind: 'nonprofit',
      label: 'River Cleanup Fund',
      href: '/dashboard/np-7',
      initials: 'RC',
    });
  });

  it('falls back to "Your organization" while the name loads', () => {
    const entries = buildWorkspaceContextEntries({
      hasDonorContext: true,
      profile: workspaceProfile,
      nonprofitName: null,
    });
    expect(entries[1].label).toBe('Your organization');
    expect(entries[1].initials).toBe('YO');
  });

  it('omits the nonprofit entry when the profile has no workspace', () => {
    const entries = buildWorkspaceContextEntries({
      hasDonorContext: true,
      profile: { user_type: 'donor', account_intent: 'donor' },
      nonprofitName: null,
    });
    expect(entries.map((entry) => entry.kind)).toEqual(['personal-giving']);
  });

  it('lists every nonprofit an identity belongs to, not just the default', () => {
    const entries = buildWorkspaceContextEntries({
      hasDonorContext: false,
      profile: {
        user_type: 'nonprofit_admin',
        workspaceAccess: {
          accessState: 'active_admin',
          nonprofitId: 'np-stars',
          memberships: [
            { nonprofitId: 'np-stars', nonprofitName: 'Stars' },
            { nonprofitId: 'np-peoples', nonprofitName: 'All Peoples' },
          ],
        },
      },
      nonprofitName: 'Stars',
    });

    expect(entries).toHaveLength(2);
    expect(entries[0]).toMatchObject({ id: 'nonprofit:np-stars', href: '/dashboard/np-stars' });
    expect(entries[1]).toMatchObject({
      id: 'nonprofit:np-peoples',
      label: 'All Peoples',
      href: '/dashboard/np-peoples',
      initials: 'AP',
    });
  });
});
