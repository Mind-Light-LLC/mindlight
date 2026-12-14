import { SupabaseClient } from 'npm:@supabase/supabase-js@2.39.3';
import type { TeamMemberRow } from '../philEnterpriseTeamRoster.ts';

export const loadOperationalOrg = async (supabase: SupabaseClient, nonprofitId: string) => {
  const [positionsRes, assignmentsRes, reportingRes, routesRes, teamMembersRes, peerLinksRes] =
    await Promise.all([
      supabase
        .from('org_positions')
        .select(
          'id, nonprofit_id, canvas_node_id, title, function_key, seniority_level, seat_status, decision_scope, capability_keys, backup_position_id, approver_position_id, visual_metadata, source, created_at, updated_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .order('created_at', { ascending: true }),
      supabase
        .from('org_position_assignments')
        .select(
          'id, nonprofit_id, position_id, team_member_id, profile_id, is_primary, status, assigned_by, assigned_at, ended_at, metadata',
        )
        .eq('nonprofit_id', nonprofitId)
        .is('ended_at', null),
      supabase
        .from('org_reporting_lines')
        .select(
          'id, nonprofit_id, parent_position_id, child_position_id, line_type, metadata, created_at',
        )
        .eq('nonprofit_id', nonprofitId),
      supabase
        .from('org_capability_routes')
        .select(
          'id, nonprofit_id, capability_key, owner_position_id, approver_position_id, escalation_position_id, backup_position_id, status, metadata, created_at, updated_at',
        )
        .eq('nonprofit_id', nonprofitId)
        .order('capability_key', { ascending: true }),
      supabase
        .from('nonprofit_team')
        .select(
          'id, nonprofit_id, profile_id, role, job_title, department, proposed_position, status, reports_to_team_member_id, profiles:profiles_public(full_name, first_name)',
        )
        .eq('nonprofit_id', nonprofitId)
        .eq('status', 'active')
        .order('joined_at', { ascending: true }),
      supabase.from('nonprofit_team_peer_links').select('*').eq('nonprofit_id', nonprofitId),
    ]);

  const error =
    positionsRes.error ||
    assignmentsRes.error ||
    reportingRes.error ||
    routesRes.error ||
    teamMembersRes.error ||
    peerLinksRes.error ||
    null;

  return {
    data: {
      positions: positionsRes.data || [],
      assignments: assignmentsRes.data || [],
      reportingLines: reportingRes.data || [],
      capabilityRoutes: routesRes.data || [],
      teamMembers: (teamMembersRes.data || []) as TeamMemberRow[],
      teamPeerLinks: peerLinksRes.data || [],
    },
    error,
  };
};
