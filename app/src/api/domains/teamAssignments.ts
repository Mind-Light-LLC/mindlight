import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TEAM ASSIGNMENTS DOMAIN API
 *
 * Manages assignment of team members to programs, events, campaigns,
 * and grant applications.
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const teamAssignmentsApi = {
  /**
   * List all assignments for a nonprofit.
   * Joins profile data so you get name/avatar with each assignment.
   */
  list: (nonprofitId: string) =>
    api.query('team_assignments', (q: any) =>
      q
        .select('*, profiles(id, display_name, avatar_url, email)')
        .eq('nonprofit_id', nonprofitId)
        .eq('status', 'active')
        .order('created_at', { ascending: false }),
    ),

  /**
   * List assignments for a specific entity.
   * @param {'program_id' | 'event_id' | 'campaign_id' | 'grant_application_id'} entityType
   * @param {string} entityId
   */
  listByEntity: (entityType, entityId) =>
    api.query('team_assignments', (q: any) =>
      q
        .select('*, profiles(id, display_name, avatar_url, email)')
        .eq(entityType, entityId)
        .eq('status', 'active')
        .order('created_at', { ascending: false }),
    ),

  /**
   * List all assignments for a specific team member.
   */
  listByMember: (profileId: string) =>
    api.query('team_assignments', (q: any) =>
      q
        .select(
          `
                *,
                nonprofit_programs(id, name, status),
                nonprofit_events(id, title, event_date),
                campaigns(id, name, status),
                nonprofit_grant_applications(id, status, amount_requested)
            `,
        )
        .eq('profile_id', profileId)
        .eq('status', 'active'),
    ),

  /**
   * Assign a team member to an entity.
   * @param {{ nonprofit_id, profile_id, role?, program_id?, event_id?, campaign_id?, grant_application_id? }} data
   */
  assign: (data: Record<string, unknown>) => api.create('team_assignments', data),

  /**
   * Update an assignment (e.g., change role or hours).
   */
  update: (id, updates) => api.update('team_assignments', id, updates),

  /**
   * Remove an assignment (soft delete — sets status to 'removed').
   */
  unassign: (id: string | number) => api.update('team_assignments', id, { status: 'removed' }),

  /**
   * Hard delete an assignment.
   */
  delete: (id: string | number) => api.delete('team_assignments', id),
};
