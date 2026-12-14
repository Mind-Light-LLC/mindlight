import api from '../client';

export type NonprofitEnrichmentJobRow = {
  id: string;
  nonprofit_id: string;
  status: string;
  error_message: string | null;
  result_summary: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

/**
 * Latest background research job for a nonprofit (for dashboard status / polling).
 */
export const nonprofitEnrichmentApi = {
  getLatestForNonprofit: async (nonprofitId: string) => {
    const { data, error } = await api.supabase
      .from('nonprofit_enrichment_jobs')
      .select('id, nonprofit_id, status, error_message, result_summary, created_at, updated_at')
      .eq('nonprofit_id', nonprofitId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    return { data: data as NonprofitEnrichmentJobRow | null, error };
  },

  /**
   * Deep ProPublica/IRS 990 enrichment for one org (revenue, expenses, NTEE, IRS
   * subsection). Writes to the nonprofits row and returns the applied fields.
   * Used by the concierge onboarding "Pulling your 990" step.
   *
   * `buildOnboardingFiles: true` asks the server, once the 990 fields are on the
   * row, to also generate the Wave 2 Financial Summary + Programs Overview
   * documents into the org's Files and Phil's corpus (server-to-server, so it
   * completes even if the tab closes). Idempotent, so it is safe to re-run.
   */
  runDeepEnrichment: async (nonprofitId: string) =>
    api.invoke('nonprofit-api', { action: 'enrich', nonprofitId, buildOnboardingFiles: true }),

  /**
   * Warm Phil's org knowledge corpus (mission, programs, financials, directory
   * profile) so Phil is grounded on the org at first-run. Used by the concierge
   * onboarding "Grounding Phil" step.
   */
  warmPhilCorpus: async (nonprofitId: string) =>
    api.invoke('phil-knowledge-indexer', { action: 'index', nonprofitId, scope: 'all' }),

  /**
   * Build the Wave 2 onboarding documents (Financial Summary + Programs Overview)
   * into the org's Files and Phil's knowledge corpus. Idempotent: re-running
   * replaces the org's onboarding documents rather than duplicating them.
   *
   * The server also triggers this at the end of `runDeepEnrichment` during
   * onboarding; call this directly to (re)build on demand, or once the org's
   * programs have finished importing (guarantees the Programs Overview captures
   * every program).
   */
  buildOnboardingFiles: async (nonprofitId: string) =>
    api.invoke('nonprofit-onboarding-files', { action: 'build', nonprofitId }),
};
