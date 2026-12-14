import { supabase } from '@lib/supabaseClient';

/**
 * Reads of what the NOFO extraction stored on the linked grant_opportunities
 * row, scoped to ONE application. Both ride the application join, so RLS on
 * nonprofit_grant_applications decides reachability: the embed returns null
 * whenever the application row is filtered out.
 *
 * Split from grantsApi.ts for modularity; they are spread back into the
 * `grantsApi` object, so callers still say `grantsApi.readFunderQuestions(...)`.
 */
export const grantOpportunityParseReads = {
  /**
   * Read the parsed "questions for the funder" the NOFO extraction stored on the
   * opportunity, for one application. RLS-scoped through the application join.
   * Returns [] (never throws) when unconfigured, unlinked, or unparsed.
   */
  readFunderQuestions: async (
    applicationId: string,
  ): Promise<{ data: unknown[]; error: { message: string } | null }> => {
    if (!supabase) return { data: [], error: { message: 'Supabase not configured' } };
    const { data, error } = await supabase
      .from('nonprofit_grant_applications')
      .select('grant_opportunity:grant_opportunities(nofo_parsed_questions)')
      .eq('id', applicationId)
      .maybeSingle();
    const opp = (data as { grant_opportunity?: { nofo_parsed_questions?: unknown } } | null)
      ?.grant_opportunity;
    const raw = opp?.nofo_parsed_questions;
    return { data: Array.isArray(raw) ? raw : [], error };
  },

  /**
   * Read the parsed NOFO extract (`solicitation_parsed`) the extraction stored
   * on the linked opportunity, for one application. Same join shape as
   * `readFunderQuestions` above.
   *
   * Exists so a bare grant (an application with zero scaffolded sections, from
   * the pre-unification intake or a scaffold step that failed mid-intake) can
   * rebuild its workspace from the parse it already paid for: no re-upload, no
   * new LLM call. Returns null (never throws) when unconfigured, unlinked, or
   * when the stored value is not a plain object.
   */
  readSolicitationParsed: async (
    applicationId: string,
  ): Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }> => {
    if (!supabase) return { data: null, error: { message: 'Supabase not configured' } };
    const { data, error } = await supabase
      .from('nonprofit_grant_applications')
      .select('grant_opportunity:grant_opportunities(solicitation_parsed)')
      .eq('id', applicationId)
      .maybeSingle();
    const opp = (data as { grant_opportunity?: { solicitation_parsed?: unknown } } | null)
      ?.grant_opportunity;
    const raw = opp?.solicitation_parsed;
    const parsed =
      raw && typeof raw === 'object' && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : null;
    return { data: parsed, error };
  },
};
