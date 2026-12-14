import { describe, expect, it } from 'vitest';
import {
  DEFAULT_WINDOW_HOURS,
  ROUTED_CAPABILITIES,
  canEditRouting,
  lastSavedAt,
  routesFromRows,
  rowsFromRoutes,
  seatIdForMember,
  seatsForTable,
  seatsFromTeam,
  seatsNeedingAPerson,
} from './routingModel';

const ORG = 'org-1';
const team = [
  {
    id: 'm-ed',
    profile_id: 'u-ed',
    role: 'executive_director',
    status: 'active',
    job_title: 'Executive Director',
    profiles: { full_name: 'Marcus Hale' },
  },
  {
    id: 'm-ops',
    profile_id: 'u-ops',
    role: 'staff',
    operator_role: 'approver',
    status: 'active',
    job_title: 'Operations',
    profiles: { full_name: 'Dana Whitfield' },
  },
  {
    id: 'm-grants',
    profile_id: 'u-grants',
    role: 'staff',
    status: 'active',
    job_title: 'Grants lead',
    profiles: { full_name: 'Priya Raman' },
  },
  { id: 'm-roster', profile_id: null, role: 'staff', status: 'active', full_name: 'Listed Only' },
  // The shape prod actually has for a roster entry (ONB-4): pending, no profile,
  // imported from the org's public staff page. It must cut no seat either.
  {
    id: 'm-roster-pending',
    profile_id: null,
    role: 'admin',
    status: 'pending',
    roster_source: 'public_staff_page',
    full_name: 'Listed Admin',
  },
  {
    id: 'm-gone',
    profile_id: 'u-gone',
    role: 'admin',
    status: 'inactive',
    profiles: { full_name: 'Former Admin' },
  },
];

const routeRow = (capability_key: string, updated_at?: string) => ({
  nonprofit_id: ORG,
  capability_key,
  owner_position_id: null,
  approver_position_id: null,
  escalation_position_id: null,
  backup_position_id: null,
  status: 'active' as const,
  metadata: {},
  updated_at,
});

describe('seatsFromTeam', () => {
  it('cuts one seat per active member with an account, and nothing for roster-only or inactive rows', () => {
    const { positions, assignments } = seatsFromTeam(ORG, team);
    expect(positions.map((p) => p.id)).toEqual([
      seatIdForMember(ORG, 'm-ed'),
      seatIdForMember(ORG, 'm-ops'),
      seatIdForMember(ORG, 'm-grants'),
    ]);
    expect(positions[0]).toMatchObject({
      nonprofit_id: ORG,
      canvas_node_id: 'member-m-ed',
      title: 'Executive Director',
      seat_status: 'filled',
      source: { source: 'routing_tab' },
    });
    expect(assignments.map((a) => a.team_member_id)).toEqual(['m-ed', 'm-ops', 'm-grants']);
    expect(assignments[1]).toMatchObject({
      position_id: seatIdForMember(ORG, 'm-ops'),
      profile_id: 'u-ops',
      status: 'active',
      is_primary: true,
    });
  });
});

describe('seatsForTable', () => {
  it('names every member seat with the role the server would enforce', () => {
    const seats = seatsForTable(ORG, team, { positions: [], assignments: [] });
    expect(seats.map((s) => [s.personName, s.approvalRole, s.canDecide])).toEqual([
      ['Marcus Hale', 'admin', true],
      ['Dana Whitfield', 'approver', true],
      ['Priya Raman', 'operator', false],
    ]);
  });

  it('keeps a saved seat nobody holds, as vacant', () => {
    const treasurer = {
      id: `${ORG}:treasurer`,
      nonprofit_id: ORG,
      canvas_node_id: 'treasurer',
      title: 'Treasurer',
      function_key: 'finance',
      seniority_level: 'board',
      seat_status: 'vacant' as const,
      decision_scope: [],
      capability_keys: [],
      backup_position_id: null,
      approver_position_id: null,
      visual_metadata: {},
      source: {},
    };
    const seats = seatsForTable(ORG, team, { positions: [treasurer], assignments: [] });
    const vacant = seats.find((s) => s.id === treasurer.id);
    expect(vacant).toMatchObject({ title: 'Treasurer', personName: null, canDecide: false });
    expect(seats).toHaveLength(4);
  });
});

describe('rowsFromRoutes and routesFromRows', () => {
  it('starts from the catalog defaults when nothing is saved', () => {
    const rows = rowsFromRoutes([]);
    expect(rows).toHaveLength(ROUTED_CAPABILITIES.length);
    const outreach = rows.find((r) => r.key === 'donors.outreach');
    const expense = rows.find((r) => r.key === 'finance.expense_approval');
    expect(outreach?.requiresApproval).toBe(false);
    expect(expense?.requiresApproval).toBe(true);
    expect(expense?.windowHours).toBe(DEFAULT_WINDOW_HOURS);
  });

  it('round-trips a saved route, including the window and the owner-sends choice', () => {
    const rows = rowsFromRoutes([]).map((r) =>
      r.key === 'grants.submission'
        ? {
            ...r,
            ownerSeatId: seatIdForMember(ORG, 'm-grants'),
            approverSeatId: seatIdForMember(ORG, 'm-ed'),
            windowHours: 72,
          }
        : r.key === 'donors.record'
          ? {
              ...r,
              ownerSeatId: seatIdForMember(ORG, 'm-ops'),
              requiresApproval: false,
              approverSeatId: seatIdForMember(ORG, 'm-ed'),
            }
          : r,
    );
    const saved = routesFromRows(ORG, rows);
    const grants = saved.find((r) => r.capability_key === 'grants.submission');
    expect(grants).toMatchObject({
      nonprofit_id: ORG,
      owner_position_id: seatIdForMember(ORG, 'm-grants'),
      approver_position_id: seatIdForMember(ORG, 'm-ed'),
      escalation_position_id: null,
      status: 'active',
      metadata: { source: 'routing_tab', requires_approval: true, window_hours: 72 },
    });
    // No approval needed never writes an approver, whatever the picker last held.
    const record = saved.find((r) => r.capability_key === 'donors.record');
    expect(record?.approver_position_id).toBeNull();
    expect(record?.metadata.requires_approval).toBe(false);

    const back = rowsFromRoutes(saved);
    expect(back.find((r) => r.key === 'grants.submission')).toMatchObject({
      windowHours: 72,
      requiresApproval: true,
    });
    expect(back.find((r) => r.key === 'donors.record')).toMatchObject({
      requiresApproval: false,
      ownerSeatId: seatIdForMember(ORG, 'm-ops'),
    });
  });

  it('reads a route saved by something else (no metadata) as needing approval when it names an approver', () => {
    const rows = rowsFromRoutes([
      { ...routeRow('finance.reporting'), owner_position_id: 'x', approver_position_id: 'y' },
    ]);
    expect(rows.find((r) => r.key === 'finance.reporting')).toMatchObject({
      requiresApproval: true,
      windowHours: DEFAULT_WINDOW_HOURS,
    });
  });
});

describe('seatsNeedingAPerson', () => {
  it('counts routes naming a vacant seat and routes that need an approver and name none', () => {
    const seats = seatsForTable(ORG, team, { positions: [], assignments: [] });
    const rows = rowsFromRoutes([]);
    // Every route that needs approval names nobody yet: 7 of 9 (outreach and record are owner-sent).
    expect(seatsNeedingAPerson(rows, seats)).toBe(7);
    const filled = rows.map((r) => ({ ...r, approverSeatId: seatIdForMember(ORG, 'm-ed') }));
    expect(seatsNeedingAPerson(filled, seats)).toBe(0);
    const vacantSeat = {
      id: 'v',
      title: 'Treasurer',
      personName: null,
      teamMemberId: null,
      approvalRole: null,
      canDecide: false,
    };
    const withVacantBackup = filled.map((r) =>
      r.key === 'finance.expense_approval' ? { ...r, backupSeatId: 'v' } : r,
    );
    expect(seatsNeedingAPerson(withVacantBackup, [...seats, vacantSeat])).toBe(1);
  });
});

describe('canEditRouting and lastSavedAt', () => {
  it('mirrors the live write policy: owner, admin, or executive director, active, by profile', () => {
    expect(canEditRouting(team, 'u-ed')).toBe(true);
    expect(canEditRouting(team, 'u-ops')).toBe(false);
    expect(canEditRouting(team, 'u-gone')).toBe(false);
    expect(canEditRouting(team, null)).toBe(false);
  });

  it('reports the latest save', () => {
    expect(lastSavedAt([])).toBeNull();
    expect(
      lastSavedAt([routeRow('a', '2026-09-15T10:00:00Z'), routeRow('b', '2026-09-15T12:00:00Z')]),
    ).toBe('2026-09-15T12:00:00Z');
  });
});
