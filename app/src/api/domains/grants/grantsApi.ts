import api from '@api/client';
import { supabase } from '@lib/supabaseClient';
import { grantOpportunityParseReads } from './grantOpportunityParseReads';

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * GRANTS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 */

/**
 * The ONE select behind `queryKeys.grants.applications`.
 *
 * That cache key has three producers (the Portfolio read, the dashboard v2
 * prefetch, and the campaigns rollup) and they used to pass three different
 * select strings. React Query does not care: whichever resolves first fills the
 * key, and every consumer trusts it for the full `staleTime`.
 *
 * On the dashboard the prefetch always won, with
 * `id, status, amount_requested, created_at, campaign_id`. The Grants board
 * renders a title, a funder, a deadline and an answer count from that same key,
 * so every card on it read "Untitled application / No deadline / Funder not
 * specified / No questions yet" no matter what the row actually held. Confirmed
 * 2026-08-20 by capturing the PostgREST requests: the enriched query returned
 * the funder and deadline correctly, and the board rendered the prefetch's rows
 * instead, in the prefetch's order.
 *
 * `*` plus the embed is a strict superset of what the other two producers asked
 * for, so pointing all three here widens their payload slightly and cannot
 * narrow anyone's.
 */
export const APPLICATIONS_ENRICHED_SELECT =
  '*, grant_opportunity:grant_opportunities(funder_name, title, deadline)';

if (typeof api.registerSchema === 'function') {
  api.registerSchema('nonprofit_grant_applications', {
    amount_requested: { type: 'number', min: 0 },
    amount_awarded: { type: 'number', min: 0 },
  });
}

export const grantsApi = {
  list: (nonprofitId: string) =>
    api.list(
      'nonprofit_grant_applications',
      { nonprofit_id: nonprofitId },
      { orderBy: 'created_at' },
    ),

  get: (id: string | number) => api.get('nonprofit_grant_applications', id),

  update: (id: string | number, data: Record<string, unknown>) =>
    api.update('nonprofit_grant_applications', id, data),

  create: (data: Record<string, unknown>) => api.create('nonprofit_grant_applications', data),

  delete: (id: string | number) => api.delete('nonprofit_grant_applications', id),

  /**
   * Server-side jurisdiction-aware grant discovery (Wave C RPC).
   * Resolves nonprofit country_code and embedding in one DB round-trip,
   * applies the jurisdiction gate, scores by embedding similarity, and
   * returns up to matchCount rows ordered by relevance.
   * Set includeAllCountries=true to bypass the jurisdiction gate.
   */
  discoverForNonprofit: (
    nonprofitId: string,
    opts: { matchCount?: number; includeAllCountries?: boolean } = {},
  ) =>
    api.rpc('match_grant_opportunities_for_nonprofit', {
      p_nonprofit_id: nonprofitId,
      p_match_count: opts.matchCount ?? 200,
      p_include_all_countries: opts.includeAllCountries ?? false,
    }),

  /**
   * Generate a grant proposal via AI.
   */
  generateProposal: (params: Record<string, unknown>) =>
    api.invoke('grant-api', { action: 'generate-proposal', ...params }),

  /** PDF text analyzed client-side; server runs NOFO extractor and saves a private opportunity + pursuit */
  parseRfpIntake: (params: Record<string, unknown>) =>
    api.invoke('grant-api', { action: 'parse-rfp-intake', ...params }),

  /**
   * Verify a nonprofit's SAM.gov registration via their UEI number.
   * Returns registration status, legal name, expiration date, etc.
   */
  verifySam: (params: Record<string, unknown>) =>
    api.invoke('nonprofit-api', { action: 'verify-sam', ...params }),

  /**
   * Create a new grant opportunity.
   */
  createOpportunity: (data: Record<string, unknown>) => api.create('grant_opportunities', data),

  // ── Knowledge Base ────────────────────────────────────────────────

  listFolders: (nonprofitId: string) =>
    api.list('nonprofit_knowledge_folders', { nonprofit_id: nonprofitId }, { orderBy: 'name' }),

  createFolder: (data: Record<string, unknown>) => api.create('nonprofit_knowledge_folders', data),

  updateFolder: (id: string | number, data: Record<string, unknown>) =>
    api.update('nonprofit_knowledge_folders', id, data),

  deleteFolder: (id: string | number) => api.delete('nonprofit_knowledge_folders', id),

  listKnowledgeBase: (nonprofitId: string) =>
    api.list('nonprofit_knowledge_base', { nonprofit_id: nonprofitId }, { orderBy: 'created_at' }),

  createKnowledgeBase: (data: Record<string, unknown>) =>
    api.create('nonprofit_knowledge_base', data),

  /**
   * Idempotent knowledge-base write. `onConflict` is the conflict target
   * (e.g. 'source_ref,source_type' for Wave 4 captured grant answers).
   */
  upsertKnowledgeBase: (data: Record<string, unknown>, onConflict: string) =>
    api.upsert('nonprofit_knowledge_base', data, { onConflict }),

  deleteKnowledgeBase: (id: string | number) => api.delete('nonprofit_knowledge_base', id),

  /**
   * Semantic search over knowledge-base chunks (Gemini embed + pgvector RPC via Edge).
   */
  searchGrantKnowledge: (params: {
    nonprofitId: string;
    query: string;
    matchCount?: number;
    matchThreshold?: number;
  }) =>
    api.invoke('grant-knowledge-search', {
      action: 'search',
      nonprofitId: params.nonprofitId,
      query: params.query,
      matchCount: params.matchCount,
      matchThreshold: params.matchThreshold,
    }),

  /**
   * NOFO / guidelines parser: structured eligibility vs nonprofit grant profile.
   */
  analyzeNofoEligibility: (params: {
    nonprofitId: string;
    guidelineText?: string;
    pdfUrl?: string;
  }) =>
    api.invoke('nofo-parser', {
      action: 'analyze',
      nonprofitId: params.nonprofitId,
      guidelineText: params.guidelineText,
      pdfUrl: params.pdfUrl,
    }),

  // ── Boilerplate ───────────────────────────────────────────────────

  listBoilerplate: (nonprofitId: string) =>
    api.list('nonprofit_boilerplate', { nonprofit_id: nonprofitId }, { orderBy: 'created_at' }),

  createBoilerplate: (data: Record<string, unknown>) => api.create('nonprofit_boilerplate', data),

  updateBoilerplate: (id: string | number, data: Record<string, unknown>) =>
    api.update('nonprofit_boilerplate', id, data),

  deleteBoilerplate: (id: string | number) => api.delete('nonprofit_boilerplate', id),

  // ── Grant Applications ────────────────────────────────────────────

  listApplications: (nonprofitId: string) =>
    api.list(
      'nonprofit_grant_applications',
      { nonprofit_id: nonprofitId },
      { orderBy: 'created_at' },
    ),

  /**
   * Applications with linked grant_opportunities (funder, title, deadline) for portfolio cards.
   */
  listApplicationsEnriched: async (nonprofitId: string) => {
    if (!supabase) return { data: [], error: { message: 'Supabase not configured' } };
    const { data, error } = await supabase
      .from('nonprofit_grant_applications')
      .select(APPLICATIONS_ENRICHED_SELECT)
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: false });
    return { data: data ?? [], error };
  },

  // What the NOFO extraction stored on the linked opportunity, read per
  // application: readFunderQuestions + readSolicitationParsed. Split into
  // ./grantOpportunityParseReads for modularity; same call surface.
  ...grantOpportunityParseReads,

  deleteApplication: (id: string) => api.delete('nonprofit_grant_applications', id),

  upsertApplication: (data, onConflict) =>
    api.upsert('nonprofit_grant_applications', data, onConflict),

  updateApplication: (id: string | number, data: Record<string, unknown>) =>
    api.update('nonprofit_grant_applications', id, data),

  // ── Grant Profiles ────────────────────────────────────────────────

  getGrantProfile: (id: string | number) => api.get('nonprofit_grant_profiles', id),

  /**
   * Insert or update the one-to-one grant scoring profile row for this nonprofit (`nonprofit_id` unique).
   */
  upsertGrantProfileByNonprofit: (nonprofitId: string, data: Record<string, unknown>) =>
    api.upsert(
      'nonprofit_grant_profiles',
      { nonprofit_id: nonprofitId, ...data },
      { onConflict: 'nonprofit_id' },
    ),

  // ── Feedback ──────────────────────────────────────────────────────

  logFeedback: (data: Record<string, unknown>) => api.insert('resonance_feedback_log', data),

  // ── Query Passthroughs ────────────────────────────────────────────

  /** Query grant_opportunities with custom builder. */
  queryOpportunities: (builder: Parameters<typeof api.query>[1]) =>
    api.query('grant_opportunities', builder),

  /** Query canonical grant records on nonprofit_grant_applications with custom builder. */
  queryNonprofitGrants: (builder: Parameters<typeof api.query>[1]) =>
    api.query('nonprofit_grant_applications', builder),

  /** Query nonprofit_grant_applications with custom builder. */
  queryApplications: (builder: Parameters<typeof api.query>[1]) =>
    api.query('nonprofit_grant_applications', builder),

  /** Query nonprofit_goals with custom builder. */
  queryGoals: (builder: Parameters<typeof api.query>[1]) => api.query('nonprofit_goals', builder),

  /** Query foundation_profiles with custom builder. */
  queryFoundations: (builder: Parameters<typeof api.query>[1]) =>
    api.query('foundation_profiles', builder),

  /** Query nonprofit_outputs with custom builder. */
  queryOutputs: (builder: Parameters<typeof api.query>[1]) =>
    api.query('nonprofit_outputs', builder),

  /**
   * Look up the nonprofit_grant_applications.id for a (nonprofit, grant_opportunity) pair.
   * Returns null if not found or supabase is not configured.
   * Used by the Wave 1 intake uploader after parse-rfp-intake creates the application row.
   */
  findApplicationIdByGrant: async (
    nonprofitId: string,
    grantOpportunityId: string,
  ): Promise<string | null> => {
    if (!supabase) return null;
    const { data } = await supabase
      .from('nonprofit_grant_applications')
      .select('id')
      .eq('nonprofit_id', nonprofitId)
      .eq('grant_opportunity_id', grantOpportunityId)
      .limit(1);
    if (!Array.isArray(data) || data.length === 0) return null;
    const id = data[0]?.id;
    return typeof id === 'string' ? id : null;
  },

  /**
   * Idempotently scaffold grant_application_sections and grant_milestones rows
   * from a parsed NOFO extract (solicitation_parsed from parse-rfp-intake).
   *
   * DB writes run via the user's JWT (supabase client uses the anon key + session
   * from the browser; RLS on both tables enforces org scope). No service-role path.
   *
   * Returns { sectionIds, milestoneIds, skipped } where skipped=true when
   * sections already existed for this application (idempotency guard).
   */
  scaffoldWorkspace: async (params: {
    applicationId: string;
    nonprofitId: string;
    sections: Array<{
      order_index: number;
      title: string;
      question_text: string | null;
      page_limit: number | null;
      kind: string;
      source_context: string | null;
    }>;
    milestones: Array<{
      order_index: number;
      title: string;
      kind: string;
      due_date: string | null;
      source: string;
      source_context: string | null;
    }>;
  }): Promise<{ sectionIds: string[]; milestoneIds: string[]; skipped: boolean }> => {
    if (!supabase) return { sectionIds: [], milestoneIds: [], skipped: false };

    const { applicationId, nonprofitId, sections, milestones } = params;

    // Idempotency check: sections
    const { data: existing } = await supabase
      .from('grant_application_sections')
      .select('id')
      .eq('application_id', applicationId)
      .limit(1);

    if (Array.isArray(existing) && existing.length > 0) {
      return { sectionIds: [], milestoneIds: [], skipped: true };
    }

    // Insert sections
    const sectionIds: string[] = [];
    if (sections.length > 0) {
      const { data: inserted } = await supabase
        .from('grant_application_sections')
        .insert(
          sections.map((s) => ({
            application_id: applicationId,
            nonprofit_id: nonprofitId,
            ...s,
            status: 'not_started',
          })),
        )
        .select('id');
      if (Array.isArray(inserted)) {
        for (const row of inserted) {
          if (typeof row.id === 'string') sectionIds.push(row.id);
        }
      }
    }

    // Idempotency check: milestones
    const { data: existingM } = await supabase
      .from('grant_milestones')
      .select('id')
      .eq('application_id', applicationId)
      .limit(1);

    const milestoneIds: string[] = [];
    if (milestones.length > 0 && !(Array.isArray(existingM) && existingM.length > 0)) {
      const { data: insertedM } = await supabase
        .from('grant_milestones')
        .insert(
          milestones.map((m) => ({
            application_id: applicationId,
            nonprofit_id: nonprofitId,
            ...m,
            status: 'open',
          })),
        )
        .select('id');
      if (Array.isArray(insertedM)) {
        for (const row of insertedM) {
          if (typeof row.id === 'string') milestoneIds.push(row.id);
        }
      }
    }

    return { sectionIds, milestoneIds, skipped: false };
  },

  /**
   * Set (or clear) which team member carries an application.
   *
   * `nonprofit_grant_applications.assignee_id` is a foreign key to
   * `nonprofit_team(id)`, so `teamMemberId` is a ROSTER ROW id, not a profile id.
   * Passing null unassigns.
   *
   * Until this existed there was no write path for `assignee_id` anywhere in the
   * product: not in src, not in an Edge function. Every application in production
   * therefore had a null owner, which made the by-person Timeline unreachable.
   * The write runs as the signed-in user under the table's existing UPDATE policy
   * ("Grant applications are updatable by users with capability"); there is no
   * service-role path.
   */
  updateAssignee: async (applicationId: string, teamMemberId: string | null) => {
    if (!supabase) return { data: null, error: null };
    return supabase
      .from('nonprofit_grant_applications')
      .update({ assignee_id: teamMemberId })
      .eq('id', applicationId)
      .select('id, assignee_id')
      .maybeSingle();
  },

  // ── Wave 2: Section + Milestone reads and draft writes ────────────────────

  /**
   * List grant_application_sections for one application, ordered by order_index.
   * NOTE: grant_application_sections is not yet in the generated Database type;
   * the hook types this result as GrantSection (see useGrantSections.ts).
   */
  listSections: async (applicationId: string) => {
    if (!supabase) return { data: [], error: null };
    return supabase
      .from('grant_application_sections')
      .select('*')
      .eq('application_id', applicationId)
      .order('order_index', { ascending: true });
  },

  /**
   * Update the draft_content of a single section.
   * NOTE: grant_application_sections is not yet in the generated Database type.
   */
  updateSectionDraft: async (sectionId: string, content: string) => {
    if (!supabase) return { data: null, error: null };
    return supabase
      .from('grant_application_sections')
      .update({ draft_content: content, updated_at: new Date().toISOString() })
      .eq('id', sectionId)
      .select('id')
      .maybeSingle();
  },

  /**
   * Mark a section as approved by recording approved_by (userId) and approved_at.
   * NOTE: grant_application_sections is not yet in the generated Database type.
   */
  approveSectionDraft: async (sectionId: string, userId: string) => {
    if (!supabase) return { data: null, error: null };
    return supabase
      .from('grant_application_sections')
      .update({
        approved_by: userId,
        approved_at: new Date().toISOString(),
        status: 'in_review',
        updated_at: new Date().toISOString(),
      })
      .eq('id', sectionId)
      .select('id')
      .maybeSingle();
  },

  /**
   * Set the workflow status of a single section.
   *
   * Exists for sections that are not written but READ: a `formatting` section is
   * a submission rule copied out of the NOFO (page limits, track selection, where
   * to file), so it is acknowledged rather than drafted, and without this it would
   * sit at `not_started` forever while looking like unfinished writing.
   * Deliberately touches `status` only; approval columns stay with
   * `approveSectionDraft`, which is a different act with a different audit meaning.
   * NOTE: grant_application_sections is not yet in the generated Database type.
   */
  setSectionStatus: async (sectionId: string, status: string) => {
    if (!supabase) return { data: null, error: null };
    return supabase
      .from('grant_application_sections')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', sectionId)
      .select('id')
      .maybeSingle();
  },

  /**
   * List grant_milestones for one application, ordered by order_index.
   * NOTE: grant_milestones is not yet in the generated Database type;
   * the hook types this result as GrantMilestone (see useGrantMilestones.ts).
   */
  listMilestones: async (applicationId: string) => {
    if (!supabase) return { data: [], error: null };
    return supabase
      .from('grant_milestones')
      .select('*')
      .eq('application_id', applicationId)
      .order('order_index', { ascending: true });
  },
};
