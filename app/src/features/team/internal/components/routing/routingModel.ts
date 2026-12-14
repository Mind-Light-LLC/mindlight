import type { OrgCapabilityRouteRow, OrgPositionAssignmentRow, OrgPositionRow } from '@api';
import { canDecideRoutedWork, effectiveOperatorRole, type OperatorRole } from '@lib/operatorRole';

/**
 * The Routing tab's model: the nine kinds of work an organization routes, the
 * seats its people hold, and the arithmetic between the three org tables and
 * the rows on screen. Pure, so the table can be pinned without a database.
 *
 * Seats are one per person here. The org chart canvas that once wrote
 * `org_positions` had many seats per person and people-less seats; the tab
 * cuts exactly one seat per active member (`<nonprofitId>:member-<teamId>`)
 * and leaves any other seat it finds in place, so a route can still name a
 * seat nobody holds (the "seat vacant" state) without the tab inventing one.
 */

/** The capability keys `resolveApprover` routes by, in the words the org reads. */
export interface RoutedCapability {
  key: string;
  group: string;
  what: string;
  detail: string;
  /** False for work the owner does without a second signature. */
  approvalByDefault: boolean;
}

export const ROUTED_CAPABILITIES: readonly RoutedCapability[] = [
  {
    key: 'finance.expense_approval',
    group: 'Finance',
    what: 'Approve an expense',
    detail: 'Reimbursements, bills, card spend',
    approvalByDefault: true,
  },
  {
    key: 'finance.reporting',
    group: 'Finance',
    what: 'Send a financial report',
    detail: 'Board packs, funder financials',
    approvalByDefault: true,
  },
  {
    key: 'grants.submission',
    group: 'Grants',
    what: 'Submit a grant application',
    detail: 'LOIs, full proposals',
    approvalByDefault: true,
  },
  {
    key: 'grants.reporting',
    group: 'Grants',
    what: 'File a grant report',
    detail: 'Interim and final reports',
    approvalByDefault: true,
  },
  {
    key: 'donors.outreach',
    group: 'Donors',
    what: 'Send donor outreach',
    detail: 'Thank-yous, updates, appeals',
    approvalByDefault: false,
  },
  {
    key: 'donors.record',
    group: 'Donors',
    what: 'Record a gift',
    detail: 'Cash, in-kind, pledges',
    approvalByDefault: false,
  },
  {
    key: 'volunteers.approvals',
    group: 'Volunteers',
    what: 'Confirm a volunteer enquiry',
    detail: 'From the public form',
    approvalByDefault: true,
  },
  {
    key: 'campaigns.publish',
    group: 'Communications',
    what: 'Publish a campaign',
    detail: 'Appeals, event pages, newsletters',
    approvalByDefault: true,
  },
  {
    key: 'team.members.manage',
    group: 'Team',
    what: "Change a team member's role",
    detail: 'Owner, admin, approver, operator',
    approvalByDefault: true,
  },
];

/** The escalation window, in hours. A domain fact (decided 2026-09-13), not a model fact. */
export const DEFAULT_WINDOW_HOURS = 48;
export const WINDOW_CHOICES: readonly number[] = [24, 48, 72];

/** The seat source stamped on everything this tab writes. */
export const ROUTING_TAB_SOURCE = 'routing_tab';

/** The team roles the live write policies on the three org tables admit. */
const ROUTE_EDITOR_ROLES: ReadonlySet<string> = new Set(['owner', 'admin', 'executive_director']);

export interface TeamRosterRow {
  id: string;
  profile_id?: string | null;
  role?: string | null;
  operator_role?: string | null;
  status?: string | null;
  job_title?: string | null;
  full_name?: string | null;
  profiles?: { full_name?: string | null } | null;
}

/** A seat as the table shows it: the person in it, or nobody. */
export interface Seat {
  id: string;
  title: string;
  personName: string | null;
  teamMemberId: string | null;
  approvalRole: OperatorRole | null;
  /** True when the seat holds someone who may decide routed work. */
  canDecide: boolean;
}

export interface RouteRowState {
  key: string;
  ownerSeatId: string | null;
  approverSeatId: string | null;
  /** False means "no approval needed": the owner does it. */
  requiresApproval: boolean;
  backupSeatId: string | null;
  windowHours: number;
}

export const seatIdForMember = (nonprofitId: string, teamMemberId: string): string =>
  `${nonprofitId}:member-${teamMemberId}`;

const displayName = (m: TeamRosterRow): string =>
  m.profiles?.full_name || m.full_name || 'Unnamed teammate';

const seatTitle = (m: TeamRosterRow): string =>
  m.job_title || (m.role || 'staff').replace(/_/g, ' ');

/** Active members with an account get a seat each. Roster-only entries have no authority to hold. */
export const activeMembers = (team: TeamRosterRow[]): TeamRosterRow[] =>
  team.filter((m) => m.status === 'active' && Boolean(m.profile_id));

/** Mirrors the live `org_capability_routes_*_norm` predicates: the viewer's team role decides. */
export function canEditRouting(team: TeamRosterRow[], userId: string | null | undefined): boolean {
  if (!userId) return false;
  const row = team.find((m) => m.profile_id === userId && m.status === 'active');
  return Boolean(row?.role && ROUTE_EDITOR_ROLES.has(row.role));
}

/** The seats the tab manages, as rows ready to upsert. */
export function seatsFromTeam(
  nonprofitId: string,
  team: TeamRosterRow[],
): { positions: OrgPositionRow[]; assignments: OrgPositionAssignmentRow[] } {
  const members = activeMembers(team);
  const positions = members.map<OrgPositionRow>((m) => ({
    id: seatIdForMember(nonprofitId, m.id),
    nonprofit_id: nonprofitId,
    canvas_node_id: `member-${m.id}`,
    title: seatTitle(m),
    function_key: null,
    seniority_level: 'staff',
    seat_status: 'filled',
    decision_scope: [],
    capability_keys: [],
    backup_position_id: null,
    approver_position_id: null,
    visual_metadata: {},
    source: { source: ROUTING_TAB_SOURCE },
  }));
  const assignments = members.map<OrgPositionAssignmentRow>((m) => ({
    nonprofit_id: nonprofitId,
    position_id: seatIdForMember(nonprofitId, m.id),
    team_member_id: m.id,
    profile_id: m.profile_id ?? null,
    is_primary: true,
    status: 'active',
    metadata: { source: ROUTING_TAB_SOURCE },
  }));
  return { positions, assignments };
}

/**
 * Every seat the table can name: the member seats (always, whether or not they
 * are saved yet) plus any other saved seat, which shows as vacant unless an
 * assignment says who holds it.
 */
export function seatsForTable(
  nonprofitId: string,
  team: TeamRosterRow[],
  saved: { positions: OrgPositionRow[]; assignments: OrgPositionAssignmentRow[] },
): Seat[] {
  const memberById = new Map(team.map((m) => [m.id, m]));
  const seats = new Map<string, Seat>();
  for (const m of activeMembers(team)) {
    const approvalRole = effectiveOperatorRole(m);
    seats.set(seatIdForMember(nonprofitId, m.id), {
      id: seatIdForMember(nonprofitId, m.id),
      title: seatTitle(m),
      personName: displayName(m),
      teamMemberId: m.id,
      approvalRole,
      canDecide: canDecideRoutedWork(approvalRole),
    });
  }
  const holderBySeat = new Map(
    saved.assignments
      .filter((a) => a.status === 'active' && !a.ended_at && a.team_member_id)
      .map((a) => [a.position_id, a.team_member_id as string]),
  );
  for (const p of saved.positions) {
    if (seats.has(p.id)) continue;
    const holder = holderBySeat.get(p.id);
    const member = holder ? memberById.get(holder) : undefined;
    const approvalRole = member ? effectiveOperatorRole(member) : null;
    seats.set(p.id, {
      id: p.id,
      title: p.title,
      personName: member ? displayName(member) : null,
      teamMemberId: member?.id ?? null,
      approvalRole,
      canDecide: approvalRole ? canDecideRoutedWork(approvalRole) : false,
    });
  }
  return [...seats.values()];
}

const windowFrom = (metadata: Record<string, unknown> | null | undefined): number => {
  const raw = metadata?.window_hours;
  return typeof raw === 'number' && WINDOW_CHOICES.includes(raw) ? raw : DEFAULT_WINDOW_HOURS;
};

/** One row per capability, from what is saved; the catalog's defaults where nothing is. */
export function rowsFromRoutes(routes: OrgCapabilityRouteRow[]): RouteRowState[] {
  const byKey = new Map(routes.map((r) => [r.capability_key, r]));
  return ROUTED_CAPABILITIES.map((cap) => {
    const saved = byKey.get(cap.key);
    if (!saved) {
      return {
        key: cap.key,
        ownerSeatId: null,
        approverSeatId: null,
        requiresApproval: cap.approvalByDefault,
        backupSeatId: null,
        windowHours: DEFAULT_WINDOW_HOURS,
      };
    }
    const requiresApproval =
      typeof saved.metadata?.requires_approval === 'boolean'
        ? saved.metadata.requires_approval
        : Boolean(saved.approver_position_id);
    return {
      key: cap.key,
      ownerSeatId: saved.owner_position_id,
      approverSeatId: saved.approver_position_id,
      requiresApproval,
      backupSeatId: saved.backup_position_id,
      windowHours: windowFrom(saved.metadata),
    };
  });
}

/**
 * Rows back to route rows. Escalation is "any approver after the window", which
 * the resolver reads as no named escalation seat; the window and the owner-sends
 * choice ride in metadata, where `resolveApprover` ignores them and the board
 * reads them.
 */
export function routesFromRows(
  nonprofitId: string,
  rows: RouteRowState[],
): OrgCapabilityRouteRow[] {
  return rows.map((row) => ({
    nonprofit_id: nonprofitId,
    capability_key: row.key,
    owner_position_id: row.ownerSeatId,
    approver_position_id: row.requiresApproval ? row.approverSeatId : null,
    escalation_position_id: null,
    backup_position_id: row.backupSeatId,
    status: 'active',
    metadata: {
      source: ROUTING_TAB_SOURCE,
      requires_approval: row.requiresApproval,
      window_hours: row.windowHours,
    },
  }));
}

/** Routes whose named seats hold nobody, or that need an approver and name none. */
export function seatsNeedingAPerson(rows: RouteRowState[], seats: Seat[]): number {
  const vacant = new Set(seats.filter((s) => !s.personName).map((s) => s.id));
  let count = 0;
  for (const row of rows) {
    const named = [
      row.ownerSeatId,
      row.backupSeatId,
      row.requiresApproval ? row.approverSeatId : null,
    ];
    if (named.some((id) => id && vacant.has(id))) count += 1;
    else if (row.requiresApproval && !row.approverSeatId) count += 1;
  }
  return count;
}

/** The most recent save across the routes, for the footer. */
export function lastSavedAt(routes: OrgCapabilityRouteRow[]): string | null {
  const stamps = routes.map((r) => r.updated_at).filter((v): v is string => Boolean(v));
  if (stamps.length === 0) return null;
  const sorted = stamps.sort();
  return sorted[sorted.length - 1] ?? null;
}
