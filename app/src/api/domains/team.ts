import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * TEAM & GOVERNANCE DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 */

export const teamApi = {
  list: (nonprofitId) =>
    api.list(
      'nonprofit_team',
      { nonprofit_id: nonprofitId },
      {
        select: '*, profiles:profiles_public(*)',
        // `full_name` lives on the joined profiles_public view, not nonprofit_team,
        // so ordering by it makes PostgREST throw "column nonprofit_team.full_name
        // does not exist" and crashes the roster (issue #322). Order by the table's
        // own order_index; callers wanting alphabetical sort do so client-side on
        // profiles.full_name.
        orderBy: 'order_index',
        ascending: true,
      },
    ),

  invites: (nonprofitId) =>
    api.list('nonprofit_invitations', { nonprofit_id: nonprofitId, status: 'pending' }),

  /**
   * Add a volunteer to the pending list by email. This is a ROW WRITE and
   * nothing more: no trigger, function, webhook or edge function sends mail on
   * a nonprofit_volunteers insert (introspected 2026-09-03; the table's only
   * trigger is volunteer_updated_at, BEFORE UPDATE). Callers must not say an
   * email went out.
   *
   * `api.create` calls `.insert()` on the TABLE builder and resolves with
   * `{ data, error }`; it never throws. The inline version this replaced called
   * `.insert()` on the builder `api.query` hands out, which is a SELECT builder
   * with no insert method, so it threw before any request left the browser and
   * the modal covered the throw with a green toast.
   *
   * Live shape (2026-09-03): `user_id uuid NOT NULL` with no default, and the
   * only INSERT policy is `WITH CHECK (user_id = auth.uid())`. An admin adding
   * someone else by email cannot satisfy either today, so the write is refused
   * and the refusal comes back here as `error` for the caller to show. Routing
   * volunteer invites through `send-team-invitation` (role `volunteer` is
   * already invitable there, and it mails) is its own cell.
   */
  inviteVolunteer: (params: { nonprofitId: string; email: string; allowedTabs: string[] }) =>
    api.create('nonprofit_volunteers', {
      nonprofit_id: params.nonprofitId,
      email: params.email.trim().toLowerCase(),
      status: 'pending',
      allowed_tabs: params.allowedTabs,
    }),

  /**
   * Volunteers for the Staffing directory. nonprofit_volunteers.user_id has no
   * foreign key, so a PostgREST embed of profiles is impossible ("Could not
   * find a relationship"): fetch the rows, then batch the profiles_public
   * lookup and stitch. profiles_public carries no email column, so the invite
   * email stored on the volunteer row fills the profile email slot.
   */
  listVolunteers: async (nonprofitId: string) => {
    const { data: rows, error } = await api.query('nonprofit_volunteers', (q) =>
      q
        .select('id, user_id, status, allowed_tabs, created_at, email')
        .eq('nonprofit_id', nonprofitId),
    );
    if (error || !rows?.length) return { data: rows || [], error };

    const userIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));
    if (!userIds.length) {
      return { data: rows.map((r) => ({ ...r, profiles: null })), error: null };
    }

    const { data: profileRows } = await api.query('profiles_public', (q) =>
      q.select('id, full_name, avatar_url').in('id', userIds),
    );
    const profilesById = new Map<string, { full_name: string | null; avatar_url: string | null }>(
      (profileRows || []).map((p) => [p.id, p]),
    );
    return {
      data: rows.map((r) => {
        const profile = profilesById.get(r.user_id);
        return {
          ...r,
          profiles: profile
            ? {
                full_name: profile.full_name,
                avatar_url: profile.avatar_url,
                email: r.email || null,
              }
            : null,
        };
      }),
      error: null,
    };
  },

  /**
   * Generic passthrough. The live UPDATE policy nonprofit_team_update_norm
   * gates WHO may update WHICH member via can_manage_nonprofit_team_member,
   * but constrains no column value, so a manager can write any status
   * nonprofit_team_status_check permits ('pending', 'active', 'inactive').
   * Deliberately left open: that actor can already write 'inactive' through
   * EmployeeCardModal, and every membership gate matches status = 'active'
   * only, so 'pending' and 'inactive' deny identically. Narrowing here would
   * not be a control either, because authenticated holds UPDATE on the table
   * and PostgREST is the trust boundary, not this module.
   */
  updateMember: (id, data) => api.update('nonprofit_team', id, data),

  removeMember: (id) => api.delete('nonprofit_team', id),

  cancelInvite: (inviteId) => api.delete('nonprofit_invitations', inviteId),

  sendInvitation: (params) => api.invoke('send-team-invitation', params),

  /**
   * Verify a volunteer log entry.
   */
  verifyVolunteerLog: (logId) =>
    api.updateWhere('volunteer_logs', { id: logId }, { status: 'verified' }),

  /**
   * Create a managed user account.
   */
  createManagedUser: (params) => api.invoke('create-managed-user', params),

  /**
   * Create a team invitation record.
   */
  createInvitation: (data) => api.create('nonprofit_invitations', data),

  /**
   * Create a new team member record.
   */
  createTeamMember: (data) => api.create('nonprofit_team', data),

  // ── Generic CRUD (for toolkit management) ─────────────────────────

  /** Generic update for toolkit tables. */
  updateRecord: (table, id, data) => api.update(table, id, data),

  /** Generic create for toolkit tables. */
  createRecord: (table, data) => api.create(table, data),

  /** Generic delete for toolkit tables. */
  deleteRecord: (table, id) => api.delete(table, id),

  peerLinkInsert: async (payload: {
    nonprofit_id: string;
    source_team_member_id: string;
    target_team_member_id: string;
    link_kind: string;
    focus_domains?: string[];
    notes?: string | null;
  }) => {
    const { data, error } = await api.supabase
      .from('nonprofit_team_peer_links')
      .insert({
        nonprofit_id: payload.nonprofit_id,
        source_team_member_id: payload.source_team_member_id,
        target_team_member_id: payload.target_team_member_id,
        link_kind: payload.link_kind,
        focus_domains: payload.focus_domains ?? [],
        notes: payload.notes ?? null,
      })
      .select('id')
      .maybeSingle();
    return { data, error };
  },

  peerLinkDelete: async (id: string) => {
    const { error } = await api.supabase.from('nonprofit_team_peer_links').delete().eq('id', id);
    return { error };
  },

  /** Query volunteer_logs. */
  queryVolunteerLogs: (builder) => api.query('volunteer_logs', builder),
};
