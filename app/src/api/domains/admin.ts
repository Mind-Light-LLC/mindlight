import api from '@api/client';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ADMIN DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Covers: admin dashboard stats, nonprofit claims, user management,
 * feature requests, and system health.
 */

export const adminApi = {
  /**
   * Fetch admin dashboard stats.
   */
  fetchStats: async () => {
    const [usersRes, claimsRes, featureReqRes] = await api.batch([
      api.supabase.from('profiles').select('*', { count: 'exact', head: true }),
      api.supabase
        .from('nonprofit_claims')
        .select('*', { count: 'exact', head: true })
        .eq('status', 'pending'),
      api.supabase.from('feature_requests').select('*').order('created_at', { ascending: false }),
    ]);

    return {
      userCount: usersRes.data || 0,
      pendingClaims: claimsRes.data || 0,
      featureRequests: featureReqRes.data || [],
    };
  },

  /**
   * Delete a nonprofit (admin action).
   */
  deleteNonprofit: (id: string | number) => api.delete('nonprofits', id),

  /**
   * Submit a nonprofit claim (routed to consolidated nonprofit-api).
   */
  submitClaim: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'submit-claim', ...params }),

  /**
   * Preview claim affiliation signals for the current claimant email.
   */
  previewClaimAffiliation: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'preview-claim-affiliation', ...params }),

  /**
   * Resolve a team join invitation token into the nonprofit and invite metadata.
   */
  resolveJoinInvite: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'resolve-join-invite', ...params }),

  /**
   * Re-evaluate a pending claim after email verification or data enrichment.
   */
  refreshClaimStatus: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'refresh-claim-status', ...params }),

  /**
   * Review a pending nonprofit claim from the platform admin queue.
   */
  reviewClaim: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'review-claim', ...params }),

  /**
   * Accept a direct team invitation and activate the matching team membership.
   */
  acceptJoinInvite: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'accept-join-invite', ...params }),

  /**
   * Confirm that the claimant's dashboard identity is fully ready before navigation.
   * `timeoutMs` bounds each poll round-trip: the create-account chain retries this
   * call in a loop, so one stalled request must never hold the whole signup open.
   */
  verifyDashboardReadiness: (
    params: Record<string, unknown>,
    options?: { accessToken?: string | null; timeoutMs?: number },
  ) =>
    api.invoke(
      'nonprofit-api',
      { action: 'verify-dashboard-readiness', ...params },
      { accessToken: options?.accessToken ?? null, timeoutMs: options?.timeoutMs },
    ),

  /**
   * Sync the claim-page dashboard readiness model with backend provisioning state.
   *
   * Accepts an explicit `accessToken` for the same reason
   * `linkCreateAccountExistingNonprofit` does: the create-account path calls this
   * immediately after `signUp`/`signIn`, when `auth.getSession()` may still
   * return null. The action now requires an authenticated caller, so a missing
   * token is a 401 rather than a silently anonymous call.
   */
  syncClaimProvisioning: (
    params: Record<string, unknown>,
    options?: { accessToken?: string | null },
  ) =>
    api.invoke(
      'nonprofit-api',
      { action: 'sync-claim-provisioning', ...params },
      { accessToken: options?.accessToken ?? null },
    ),

  /**
   * Submit a server-authorized join request for an already claimed nonprofit.
   *
   * Takes an explicit `accessToken` because `provisionCreateAccountWorkspace`
   * calls this in the post-signup window where the session may not have
   * settled. See `linkCreateAccountExistingNonprofit` for the same pattern.
   */
  submitJoinRequest: (params: Record<string, unknown>, options?: { accessToken?: string | null }) =>
    api.invoke(
      'nonprofit-api',
      { action: 'submit-join-request', ...params },
      { accessToken: options?.accessToken ?? null },
    ),

  /**
   * Create-account fast path: claim an in-DB nonprofit with no active admins (JWT user).
   *
   * Accepts an explicit `accessToken` because this is called immediately after
   * `signUp`/`signIn`, when `auth.getSession()` may still return null.
   */
  linkCreateAccountExistingNonprofit: (
    params: {
      nonprofitId: string;
      positionTitle: string;
      fullName: string;
      adminIntent?: boolean;
    },
    options?: { accessToken?: string | null },
  ) =>
    api.invoke(
      'nonprofit-api',
      { action: 'create-account-link-existing-nonprofit', ...params },
      { accessToken: options?.accessToken ?? null },
    ),

  /**
   * Create-account EIN path: verify and provision a nonprofit workspace from the provided EIN.
   *
   * Accepts an explicit `accessToken` for the same reason as above.
   */
  createAccountProvisionFromEin: (
    params: {
      ein: string;
      workEmail: string;
      organizationName: string;
      fullName: string;
      positionTitle: string;
      websiteUrl?: string;
      /**
       * ISO 3166-1 alpha-2. Decides which identifier format is accepted and,
       * server-side, which jurisdiction resolution is stamped on the new row.
       * Absent means the United States, which is the pre-spine default.
       */
      country?: string;
      /** Explicit opt-in when provisioning an unregistered or ID-pending workspace. */
      allowUnregistered?: boolean;
      city?: string;
      state?: string;
      description?: string;
      logoUrl?: string;
    },
    options?: { accessToken?: string | null },
  ) =>
    api.invoke(
      'nonprofit-api',
      { action: 'create-account-provision-from-ein', ...params },
      { accessToken: options?.accessToken ?? null },
    ),

  /**
   * Force password reset for a user (admin action).
   */
  forcePasswordReset: (params: Record<string, unknown>) =>
    api.invoke('admin-force-password', params),

  /**
   * Create a nonprofit claim record.
   */
  createClaim: (data: Record<string, unknown>) => api.create('nonprofit_claims', data),

  /**
   * Create a protocol request.
   */
  createProtocolRequest: (data: Record<string, unknown>) => api.insert('protocol_requests', data),

  /**
   * Update an onboarding lead.
   */
  updateOnboardingLead: (id: string | number, data: Record<string, unknown>) =>
    api.update('onboarding_leads', id, data),

  /**
   * Create an onboarding lead.
   */
  createOnboardingLead: (data: Record<string, unknown>) => api.create('onboarding_leads', data),

  /**
   * List nonprofits (admin context).
   */
  listNonprofits: (filters: Record<string, unknown>, options?: Record<string, unknown>) =>
    api.list('nonprofits', filters, options),

  /**
   * Update a nonprofit claim.
   */
  updateClaim: (id: string | number, data: Record<string, unknown>) =>
    api.update('nonprofit_claims', id, data),

  /**
   * Send a team invitation on behalf of a platform admin (white-glove
   * onboarding). The edge function short-circuits its tier check for callers
   * whose `profiles.role = 'admin'`, so an admin can invite into any org. The
   * invitee accepts via the `/join?token=` path, which binds them straight to
   * this org as an active member (no approval wait).
   */
  sendTeamInvitation: (params: { nonprofit_id: string; email: string; role: string }) =>
    api.invoke('send-team-invitation', params),

  /**
   * Search nonprofits by name for the white-glove org picker. Admins see all
   * rows (is_admin RLS short-circuit), including unclaimed directory orgs whose
   * `owner_id` is still null.
   */
  searchNonprofitsByName: (term: string) =>
    api.query('nonprofits', (q: any) =>
      q
        .select('id, name, website_url, owner_id, logo_url')
        .ilike('name', `%${term}%`)
        .order('name', { ascending: true })
        .limit(10),
    ),
};
