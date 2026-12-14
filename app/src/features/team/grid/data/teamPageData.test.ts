import { describe, expect, it } from 'vitest';
import type { TeamInvitation } from '@api';
import { pendingInvitesOf, pendingOutboundCount, readOf, staffOf } from './teamPageData';
import { teamPageFixture } from './teamPageFixture';

describe('readOf', () => {
  it('is loading, ready, or failed with the read own message, and a message wins', () => {
    expect(readOf(true, null)).toEqual({ state: 'loading', error: null });
    expect(readOf(false, null)).toEqual({ state: 'ready', error: null });
    expect(readOf(true, 'Network down')).toEqual({ state: 'failed', error: 'Network down' });
  });
});

describe('staffOf', () => {
  it('splits active teammates from people listed with no account, without volunteers', () => {
    const { active, listed } = staffOf(teamPageFixture().team);
    expect(active.map((member) => member.id)).toEqual([
      'team-maya',
      'team-dana',
      'team-grace',
      'team-leo',
      'team-ivy',
    ]);
    expect(listed.map((member) => member.id)).toEqual(['team-sam']);
  });

  it('leaves out a pending row that already has a profile, and interns', () => {
    const { active, listed } = staffOf([
      { id: 'invited', profile_id: 'u-9', role: 'staff', status: 'pending' },
      { id: 'intern', profile_id: 'u-8', role: 'intern', status: 'active' },
      { id: 'gone', profile_id: 'u-7', role: 'staff', status: 'inactive' },
    ]);
    expect([...active, ...listed]).toEqual([]);
  });
});

describe('pendingInvitesOf and pendingOutboundCount', () => {
  it('keeps invitations still waiting, as the Staff tab counts them', () => {
    const noStatus = { id: 'i3', nonprofit_id: 'o', email: 'c@example.org' } as TeamInvitation;
    const invitations = [...teamPageFixture().invitations, noStatus];
    expect(pendingInvitesOf(invitations).map((invite) => invite.id)).toEqual(['invite-1', 'i3']);
  });

  it('counts staged and drafted messages only', () => {
    const rows = [{ status: 'staged' }, { status: 'drafted' }, { status: 'sent' }, { status: 'failed' }];
    expect(pendingOutboundCount(rows as Parameters<typeof pendingOutboundCount>[0])).toBe(2);
    expect(pendingOutboundCount([])).toBe(0);
  });
});
