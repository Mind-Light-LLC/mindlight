/**
 * programStaff — resolve a program's assigned people against the real roster.
 *
 * Two fields describe a program's staffing and only one of them names anybody:
 *
 *   assigned_staff (jsonb[])  ids picked from nonprofit_team. The truth.
 *   staff_count    (int)      a number someone typed. Names nobody.
 *
 * Verified on prod 2026-08-03: NO program in any org has a non-empty
 * assigned_staff, while the test org's programs report 1 to 3 staff. Every one
 * of those numbers came from the manual fallback in assembleProgramSavePayload.
 * So the card was reporting staffing that could not be traced to a person.
 *
 * The id contract is `nonprofit_team.id`, matching `assignee_id` elsewhere in
 * the product. The picker used to write `profile_id || id`, so the resolver
 * accepts EITHER and normalizes; since no stored row has a non-empty array, no
 * data is being reinterpreted, only future writes standardized.
 */

/** The roster shape this module needs. A subset of a nonprofit_team row. */
export interface RosterMember {
  id: string;
  profile_id?: string | null;
  job_title?: string | null;
  role?: string | null;
  profiles?: { full_name?: string | null; avatar_url?: string | null } | null;
}

export interface ResolvedStaffMember {
  id: string;
  name: string;
  title: string;
  avatarUrl: string | null;
}

/**
 * A member's display name. `nonprofit_team` has no name column, so it comes
 * from the joined profile; a seat with no profile row (an invited-but-never-
 * onboarded member) still deserves a label rather than a blank chip.
 */
export function rosterMemberName(member: RosterMember): string {
  const full = member.profiles?.full_name?.trim();
  if (full) return full;
  const title = member.job_title?.trim();
  if (title) return title;
  return 'Team member';
}

/** Index a roster by BOTH keys an assignment might have been stored under. */
export function indexRoster(roster: RosterMember[]): Map<string, RosterMember> {
  const byId = new Map<string, RosterMember>();
  for (const member of roster) {
    if (typeof member?.id === 'string' && member.id) byId.set(member.id, member);
    if (typeof member?.profile_id === 'string' && member.profile_id) {
      // Only as a fallback: a real team-row id must never lose to a profile id.
      if (!byId.has(member.profile_id)) byId.set(member.profile_id, member);
    }
  }
  return byId;
}

function toIdList(assigned: unknown): string[] {
  if (!Array.isArray(assigned)) return [];
  return assigned.filter((id): id is string => typeof id === 'string' && id.trim().length > 0);
}

export interface ProgramStaffing {
  /** The single point of contact, when one is named AND still on the roster. */
  lead: ResolvedStaffMember | null;
  /** Assigned people who resolve to a real roster seat. */
  members: ResolvedStaffMember[];
  /** Ids stored on the program that match nobody on the roster. */
  unresolvedCount: number;
  /**
   * What to show as the headcount. The roster wins whenever anyone is assigned;
   * the typed number is only a fallback, and `countIsAttributed` says which one
   * you got so the UI can be honest about it.
   */
  count: number;
  countIsAttributed: boolean;
}

export function resolveProgramStaffing(
  program: {
    assigned_staff?: unknown;
    staff_count?: number | null;
    lead_team_member_id?: string | null;
  },
  roster: RosterMember[],
): ProgramStaffing {
  const ids = toIdList(program?.assigned_staff);
  const byId = indexRoster(roster);

  // A lead who has left the org resolves to nobody. Showing a stale name is
  // worse than showing none, because the whole point is that you can go ask them.
  const leadRow =
    typeof program?.lead_team_member_id === 'string' && program.lead_team_member_id
      ? byId.get(program.lead_team_member_id)
      : undefined;

  const members: ResolvedStaffMember[] = [];
  const seen = new Set<string>();
  let unresolvedCount = 0;

  for (const id of ids) {
    const member = byId.get(id);
    if (!member) {
      unresolvedCount += 1;
      continue;
    }
    // Two stored ids can point at one seat (a team id and its profile id).
    if (seen.has(member.id)) continue;
    seen.add(member.id);
    members.push({
      id: member.id,
      name: rosterMemberName(member),
      title: member.job_title?.trim() || member.role?.trim() || '',
      avatarUrl: member.profiles?.avatar_url ?? null,
    });
  }

  const lead = leadRow
    ? {
        id: leadRow.id,
        name: rosterMemberName(leadRow),
        title: leadRow.job_title?.trim() || leadRow.role?.trim() || '',
        avatarUrl: leadRow.profiles?.avatar_url ?? null,
      }
    : null;

  if (members.length > 0) {
    return { lead, members, unresolvedCount, count: members.length, countIsAttributed: true };
  }

  const typed = typeof program?.staff_count === 'number' ? program.staff_count : 0;
  return {
    lead,
    members: [],
    unresolvedCount,
    count: typed > 0 ? typed : 0,
    countIsAttributed: false,
  };
}
