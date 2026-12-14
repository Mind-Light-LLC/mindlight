import { describe, expect, it } from 'vitest';
import { buildFieldPrograms, buildStaffSeats, roleLabel } from './philPageAccessModel';

const team = [
  {
    id: 'seat-1',
    profile_id: 'u-1',
    status: 'active',
    role: 'executive_director',
    full_name: 'Dana Ruiz',
  },
  {
    id: 'seat-2',
    profile_id: 'u-2',
    status: 'active',
    role: 'staff',
    operator_role: 'admin',
    invite_email: 'lee@example.org',
  },
  { id: 'seat-3', profile_id: 'u-3', status: 'invited', role: 'staff', full_name: 'Sam Ito' },
];

const seat = (id: string, name: string, role: string) => ({
  id,
  name,
  role,
  doors: 'Workspace, iMessage',
  status: 'Active',
});

describe('buildStaffSeats', () => {
  it('lists active seats with name, role, doors and status', () => {
    expect(buildStaffSeats(team, ['Workspace', 'iMessage'])).toEqual([
      seat('seat-1', 'Dana Ruiz', 'Executive director'),
      seat('seat-2', 'lee@example.org', 'Admin'),
    ]);
  });

  it('is null until the roster loads, never an empty team', () => {
    expect(buildStaffSeats(undefined, [])).toBeNull();
    expect(buildStaffSeats([], [])).toEqual([]);
    expect(roleLabel('')).toBe('Role not set');
  });
});

describe('buildFieldPrograms', () => {
  it('says whether each program has a field line, with its lead and crew phones', () => {
    const rows = buildFieldPrograms(
      [
        { id: 'p1', name: 'Food pantry', lead_team_member_id: 'seat-1' },
        { id: 'p2', name: 'Tutoring', lead_team_member_id: 'u-2' },
        { id: 'p3', name: '', lead_team_member_id: 'gone' },
      ],
      new Map([
        ['p1', [{ active: true }, { active: true }]],
        ['p2', [{ active: true }, { active: false }]],
      ]),
      team,
    );
    expect(rows.map((r) => [r.name, r.lead, r.phones, r.line, r.tone])).toEqual([
      ['Food pantry', 'Dana Ruiz', '2 phones', 'Set up', 'on'],
      ['Tutoring', 'lee@example.org', '1 of 2 active', 'Set up', 'on'],
      ['Unnamed program', 'Not set', 'None', 'Not set up', 'off'],
    ]);
  });
});
