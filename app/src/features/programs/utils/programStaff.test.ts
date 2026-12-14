import { describe, expect, it } from 'vitest';
import { indexRoster, resolveProgramStaffing, rosterMemberName } from './programStaff';

const ROSTER = [
  {
    id: 'team-1',
    profile_id: 'profile-1',
    job_title: 'Executive Director',
    role: 'admin',
    profiles: { full_name: 'Dishant Pujara', avatar_url: 'https://example.test/a.png' },
  },
  {
    id: 'team-2',
    profile_id: 'profile-2',
    job_title: 'Program Director',
    role: 'staff',
    profiles: { full_name: 'Ada Iyer', avatar_url: null },
  },
  // A real prod shape: a seat whose profile row carries no name.
  { id: 'team-3', profile_id: 'profile-3', job_title: 'Phil Smoke Monitor', role: 'staff' },
];

describe('rosterMemberName', () => {
  it('prefers the profile name', () => {
    expect(rosterMemberName(ROSTER[0])).toBe('Dishant Pujara');
  });

  it('falls back to the job title when the profile has no name', () => {
    expect(rosterMemberName(ROSTER[2])).toBe('Phil Smoke Monitor');
  });

  it('never renders a blank chip', () => {
    expect(rosterMemberName({ id: 'team-9' })).toBe('Team member');
  });
});

describe('indexRoster', () => {
  it('resolves a seat by team id or profile id', () => {
    const byId = indexRoster(ROSTER);
    expect(byId.get('team-1')?.id).toBe('team-1');
    expect(byId.get('profile-1')?.id).toBe('team-1');
  });

  it('never lets a profile id shadow a real team id', () => {
    // A collision would silently reassign a program to the wrong person.
    const byId = indexRoster([
      { id: 'shared', profile_id: 'other', profiles: { full_name: 'Correct' } },
      { id: 'second', profile_id: 'shared', profiles: { full_name: 'Wrong' } },
    ]);
    expect(byId.get('shared')?.profiles?.full_name).toBe('Correct');
  });
});

describe('resolveProgramStaffing', () => {
  it('names the assigned people and counts them, ignoring the typed number', () => {
    const out = resolveProgramStaffing(
      { assigned_staff: ['team-1', 'team-2'], staff_count: 9 },
      ROSTER,
    );

    expect(out.members.map((m) => m.name)).toEqual(['Dishant Pujara', 'Ada Iyer']);
    expect(out.count).toBe(2);
    expect(out.countIsAttributed).toBe(true);
  });

  it('reports a typed count as unattributed when nobody is assigned', () => {
    // This is every program on prod today: a number naming nobody.
    const out = resolveProgramStaffing({ assigned_staff: [], staff_count: 3 }, ROSTER);

    expect(out.members).toEqual([]);
    expect(out.count).toBe(3);
    expect(out.countIsAttributed).toBe(false);
  });

  it('accepts a legacy profile-id assignment and does not double count it', () => {
    const out = resolveProgramStaffing(
      { assigned_staff: ['profile-1', 'team-1'], staff_count: null },
      ROSTER,
    );

    expect(out.members.map((m) => m.id)).toEqual(['team-1']);
    expect(out.count).toBe(1);
  });

  it('counts an id matching nobody as unresolved rather than inflating the roster', () => {
    const out = resolveProgramStaffing(
      { assigned_staff: ['team-1', 'demo-1'], staff_count: null },
      ROSTER,
    );

    expect(out.members.map((m) => m.name)).toEqual(['Dishant Pujara']);
    expect(out.unresolvedCount).toBe(1);
    expect(out.count).toBe(1);
  });

  it('returns an empty, unattributed staffing when there is nothing at all', () => {
    const out = resolveProgramStaffing({ assigned_staff: null, staff_count: null }, ROSTER);

    expect(out.count).toBe(0);
    expect(out.countIsAttributed).toBe(false);
  });
});

describe('program lead', () => {
  it('resolves the point of contact and marks it separately from the crew', () => {
    const out = resolveProgramStaffing(
      { assigned_staff: ['team-1', 'team-2'], lead_team_member_id: 'team-2' },
      ROSTER,
    );

    expect(out.lead?.name).toBe('Ada Iyer');
    expect(out.members).toHaveLength(2);
  });

  it('resolves no lead when the named person has left the roster', () => {
    // A stale name is worse than none: the point is that you can go ask them.
    const out = resolveProgramStaffing(
      { assigned_staff: ['team-1'], lead_team_member_id: 'team-gone' },
      ROSTER,
    );

    expect(out.lead).toBeNull();
    expect(out.members.map((m) => m.name)).toEqual(['Dishant Pujara']);
  });

  it('still names a lead on a program whose crew was never filled in', () => {
    const out = resolveProgramStaffing(
      { assigned_staff: [], staff_count: 3, lead_team_member_id: 'team-1' },
      ROSTER,
    );

    expect(out.lead?.name).toBe('Dishant Pujara');
    expect(out.countIsAttributed).toBe(false);
  });
});
