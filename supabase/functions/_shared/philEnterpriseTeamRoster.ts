/**
 * Builds semantic memory entries from nonprofit_team + collaboration edges so Phil
 * can route questions to the right people (reporting lines + explicit peer links).
 */

export type TeamMemberRow = {
  id: string;
  profile_id?: string | null;
  role?: string | null;
  job_title?: string | null;
  department?: string | null;
  proposed_position?: string | null;
  reports_to_team_member_id?: string | null;
  profiles?: { full_name?: string | null; first_name?: string | null } | null;
};

type PeerLinkRow = {
  id: string;
  nonprofit_id: string;
  source_team_member_id: string;
  target_team_member_id: string;
  link_kind: string;
  focus_domains?: string[] | null;
  notes?: string | null;
};

const displayName = (m?: TeamMemberRow | null): string => {
  if (!m) return 'Unknown teammate';
  const fn = m.profiles?.full_name?.trim() || m.profiles?.first_name?.trim();
  if (fn) return fn;
  return (m.profile_id || 'Teammate').slice(0, 8);
};

export function buildNonprofitTeamRosterMemoryEntries({
  nonprofitId,
  teamMembers = [],
  peerLinks = [],
}: {
  nonprofitId: string;
  teamMembers?: TeamMemberRow[];
  peerLinks?: PeerLinkRow[];
}) {
  if (!teamMembers.length) return [];

  const memberById = new Map(teamMembers.map((m) => [m.id, m]));
  const rosterLines = teamMembers.slice(0, 48).map((m) => {
    const name = displayName(m);
    const role = m.role || 'staff';
    const job = m.job_title ? `, ${m.job_title}` : '';
    const dept = m.department ? ` (${m.department})` : '';
    const mgrId = m.reports_to_team_member_id || null;
    const mgr = mgrId ? displayName(memberById.get(mgrId)) : null;
    const reports = mgr ? `; reports to ${mgr}` : '';
    return `- ${name}: role ${role}${job}${dept}${reports}`;
  });

  const linkLines = (peerLinks || [])
    .slice(0, 60)
    .map((l) => {
      const a = memberById.get(l.source_team_member_id);
      const b = memberById.get(l.target_team_member_id);
      if (!a || !b) return null;
      const domains =
        Array.isArray(l.focus_domains) && l.focus_domains.length
          ? ` [${l.focus_domains.join(', ')}]`
          : '';
      const note = l.notes?.trim() ? ` — ${l.notes.trim()}` : '';
      const verb = String(l.link_kind || 'collaborates').replace(/_/g, ' ');
      return `- ${displayName(a)} ${verb} ${displayName(b)}${domains}${note}`;
    })
    .filter((line): line is string => Boolean(line));

  const content = [
    `Workspace nonprofit_team roster (${teamMembers.length} active records):`,
    ...rosterLines,
    linkLines.length > 0
      ? `\nCollaboration / handoff links (directed — use when routing work or questions):`
      : null,
    ...linkLines,
    `\nPhil guidance: Prefer involving the teammate whose role, department, or link matches the user's topic. When unclear, name likely owners or ask who owns the area. Richer per-person nuance also accumulates from phil_member_contexts and conversation memory.`,
  ]
    .filter(Boolean)
    .join('\n');

  return [
    {
      id: `org:${nonprofitId}:nonprofit_team_roster`,
      nonprofit_id: nonprofitId,
      assistant_key: null,
      memory_type: 'org',
      scope: 'nonprofit',
      status: 'active',
      confidence: 0.91,
      pinned: true,
      visibility: 'team',
      content,
      structured_payload: {
        kind: 'nonprofit_team_graph',
        member_count: teamMembers.length,
        peer_link_count: peerLinks?.length || 0,
        members: teamMembers.slice(0, 48).map((m) => ({
          team_member_id: m.id,
          profile_id: m.profile_id || null,
          display_name: displayName(m),
          role: m.role || null,
          job_title: m.job_title || null,
          department: m.department || null,
          proposed_position: m.proposed_position || null,
          reports_to_team_member_id: m.reports_to_team_member_id || null,
        })),
        peer_links: (peerLinks || []).slice(0, 60),
      },
      source_refs: [{ source: 'nonprofit_team' }, { source: 'nonprofit_team_peer_links' }],
    },
  ];
}
