import { describe, expect, it } from 'vitest';
import type { TeamInvitation } from '@api';
import { cardSize, type StencilView } from '@features/widgets';
import { teamPageFixture } from '../data/teamPageFixture';
import { ROSTER_EMPTY, staffFace, staffFigureModel } from './staffFace';

const page = teamPageFixture();
const ready = (face: ReturnType<typeof staffFace>) => {
  if (face.state !== 'ready') throw new Error(`expected ready, got ${face.state}`);
  return face;
};

describe('staffFace', () => {
  it('counts people, who can approve and pending invites, each against its whole', () => {
    expect(staffFace(page)).toEqual({
      state: 'ready',
      people: { value: 5, of: 6, unit: 'people' },
      canApprove: { value: 3, of: 5, unit: 'can approve' },
      pendingInvites: { value: 1, of: 2, unit: 'invite pending' },
      listedCount: 1,
      line: '3 can approve. 1 invite is pending.',
    });
  });

  it('words the invites line for none and for several', () => {
    expect(ready(staffFace({ ...page, invitations: [] })).line).toBe(
      '3 can approve. No invites pending.',
    );
    const more: TeamInvitation = { ...page.invitations[0], id: 'invite-3' };
    const face = ready(staffFace({ ...page, invitations: [...page.invitations, more] }));
    expect(face.line).toBe('3 can approve. 2 invites are pending.');
    expect(face.pendingInvites).toEqual({ value: 2, of: 3, unit: 'invites pending' });
  });

  it('does not count a teammate with no account as able to approve', () => {
    const team = page.team.map((member) =>
      member.id === 'team-dana' ? { ...member, profile_id: null } : member,
    );
    expect(ready(staffFace({ ...page, team })).canApprove).toMatchObject({ value: 2, of: 5 });
  });

  it('says one person in the singular', () => {
    const face = ready(staffFace({ ...page, team: [page.team[0]] }));
    expect(face.people).toEqual({ value: 1, of: 1, unit: 'person' });
  });

  it('says the roster may not have arrived instead of claiming nobody', () => {
    const empty = { state: 'empty', sentence: ROSTER_EMPTY };
    expect(staffFace({ ...page, team: [] })).toEqual(empty);
    // Volunteers alone are not staff: they belong to the Volunteers card.
    const volunteers = page.team.filter((member) => member.role === 'volunteer');
    expect(staffFace({ ...page, team: volunteers })).toEqual(empty);
  });
});

describe('staffFigureModel', () => {
  const wideView: StencilView = { size: cardSize(2, 1), sizeClass: 'wide', visibility: 'full' };

  it('maps staff counts and approver chip cleanly and appends Totals only at summary', () => {
    const face = staffFace(page);
    expect(staffFigureModel(face, wideView)).toEqual({
      value: { display: '5', unit: 'of 6 people', zero: false },
      status: { label: '3 of 5 can approve', tone: 'ok' },
      line: '3 can approve. 1 invite is pending.',
      action: { label: 'Open staff' },
    });
    expect(staffFigureModel(face, { ...wideView, visibility: 'summary' }).line).toBe(
      '3 can approve. 1 invite is pending. Totals only.',
    );
    expect(staffFigureModel({ state: 'empty', sentence: ROSTER_EMPTY }, wideView).value.zero).toBe(
      true,
    );
  });
});
