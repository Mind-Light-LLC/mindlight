import api from '@api/client';

export type StyleFamily = 'editorial' | 'report' | 'modern' | 'signal' | 'letter';

export const contentAiApi = {
  donationsByMonth: (nonprofitId: string, months = 12) =>
    api.rpc('content_ai_donations_by_month', {
      p_nonprofit_id: nonprofitId,
      p_months: months,
    }),

  getAiBrief: (nonprofitId: string) =>
    api.get('nonprofit_ai_brief', nonprofitId, { column: 'nonprofit_id' }),

  getStyleProfile: (nonprofitId: string) =>
    api.get('nonprofit_style_profile', nonprofitId, { column: 'nonprofit_id' }),

  saveStyleProfile: (
    nonprofitId: string,
    payload: Partial<{
      family: StyleFamily;
      density: number;
      era: number;
      playfulness: number;
      chart_style: string;
      animation_level: string;
    }>,
  ) =>
    api.upsert(
      'nonprofit_style_profile',
      { nonprofit_id: nonprofitId, updated_at: new Date().toISOString(), ...payload },
      { onConflict: 'nonprofit_id' },
    ),

  getContentRun: (runId: string) => api.get('content_generation_runs', runId),

  /**
   * Phase 6 hook — Remotion, asset library, Phil review. Not wired yet.
   */
  advancedPlaceholder: async () => ({ available: false as const, phase: 6 as const }),
};
