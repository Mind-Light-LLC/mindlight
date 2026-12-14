import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * SOCIAL MEDIA DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Covers: Social media connections (OAuth tokens), post drafts, scheduling.
 * Tables: social_connections, social_post_drafts
 */

/**
 * Every social_connections column except access_token, refresh_token and
 * token_expires_at. The browser holds SELECT on these columns only (DB-02
 * migration), so `*`, including the implicit `*` of an upsert or update that
 * returns its row, is refused. Tokens are read by the service role alone.
 */
const SOCIAL_CONNECTION_COLUMNS =
  'id, nonprofit_id, connected_by, platform, platform_user_id, platform_username, ' +
  'platform_display_name, platform_avatar_url, scopes, page_id, page_name, is_active, ' +
  'connection_status, last_posted_at, last_error, connected_at, created_at, updated_at';

/** One connection per platform per org. */
const ONE_PER_PLATFORM = { onConflict: 'nonprofit_id,platform' };

const upsertSocialConnection = (data: Record<string, unknown>) =>
  api.supabase
    .from('social_connections')
    .upsert(data, ONE_PER_PLATFORM)
    .select(SOCIAL_CONNECTION_COLUMNS)
    .single();

export const socialApi = {
  // ── Connections ─────────────────────────────────────────────────────

  /**
   * Get all social connections for a nonprofit.
   */
  getConnections: (nonprofitId: string) =>
    api.list(
      'social_connections',
      { nonprofit_id: nonprofitId },
      {
        select: SOCIAL_CONNECTION_COLUMNS,
        orderBy: 'platform',
        ascending: true,
      },
    ),

  /**
   * Get a specific platform connection.
   */
  getConnection: (nonprofitId, platform) =>
    api.list(
      'social_connections',
      {
        nonprofit_id: nonprofitId,
        platform,
      },
      { select: SOCIAL_CONNECTION_COLUMNS, limit: 1 },
    ),

  /**
   * Create or update a social connection (e.g., after OAuth callback).
   */
  upsertConnection: (data: Record<string, unknown>) => upsertSocialConnection(data),

  /**
   * Save handle/URL for a platform (manual linking — no OAuth).
   * Creates a connection record with status 'connected' and the username.
   */
  saveHandle: async (nonprofitId, platform, handle, userId) => {
    if (!handle || !handle.trim()) {
      // If clearing, delete the connection
      return api.query('social_connections', (q: any) =>
        q.delete().eq('nonprofit_id', nonprofitId).eq('platform', platform),
      );
    }

    return upsertSocialConnection({
      nonprofit_id: nonprofitId,
      platform,
      platform_username: handle.trim(),
      connection_status: 'connected',
      connected_by: userId,
      is_active: true,
    });
  },

  /**
   * Disconnect a platform.
   */
  disconnect: async (nonprofitId, platform) => {
    const { data } = await api.list(
      'social_connections',
      {
        nonprofit_id: nonprofitId,
        platform,
      },
      { select: 'id', limit: 1 },
    );

    if (data?.[0]) {
      // Writing the token columns needs UPDATE only, which the browser keeps; the
      // returned row names its columns because SELECT on the tokens is withheld.
      return api.supabase
        .from('social_connections')
        .update({
          is_active: false,
          connection_status: 'revoked',
          access_token: null,
          refresh_token: null,
        })
        .eq('id', data[0].id)
        .select(SOCIAL_CONNECTION_COLUMNS)
        .single();
    }
    return { data: null, error: null };
  },

  /**
   * Get connection count for a nonprofit.
   */
  getConnectionCount: async (nonprofitId: string) => {
    const { data } = await api.list(
      'social_connections',
      { nonprofit_id: nonprofitId, is_active: true },
      { select: 'id' },
    );
    return data?.length || 0;
  },

  // ── Post Drafts ─────────────────────────────────────────────────────

  /**
   * Get all post drafts for a nonprofit, optionally filtered by status.
   */
  getDrafts: (nonprofitId: string, status: string | null = null) => {
    const filters: Record<string, unknown> = { nonprofit_id: nonprofitId };
    if (status) filters.status = status;
    return api.list('social_post_drafts', filters, {
      orderBy: 'created_at',
      ascending: false,
      limit: 50,
    });
  },

  /**
   * Create a new post draft.
   */
  createDraft: (draft) => api.create('social_post_drafts', draft),

  /**
   * Create multiple drafts at once (e.g., from Phil Storyteller).
   */
  createDrafts: async (drafts) => {
    const results = [];
    for (const draft of drafts) {
      const result = await api.create('social_post_drafts', draft);
      results.push(result);
    }
    return results;
  },

  /**
   * Update a draft (edit content, change status, schedule).
   */
  updateDraft: (draftId, updates) => api.update('social_post_drafts', draftId, updates),

  /**
   * Approve a draft for posting.
   */
  approveDraft: (draftId) => api.update('social_post_drafts', draftId, { status: 'approved' }),

  /**
   * Schedule a draft for future posting.
   */
  scheduleDraft: (draftId, scheduledFor) =>
    api.update('social_post_drafts', draftId, {
      status: 'scheduled',
      scheduled_for: scheduledFor,
    }),

  /**
   * Delete a draft.
   */
  deleteDraft: (draftId) => api.delete('social_post_drafts', draftId),

  /**
   * Mark a draft as posted.
   */
  markPosted: (draftId, platformPostId = null, platformResponse = null) =>
    api.update('social_post_drafts', draftId, {
      status: 'posted',
      posted_at: new Date().toISOString(),
      platform_post_id: platformPostId,
      platform_response: platformResponse || {},
    }),
};

export default socialApi;
