const STUB_RESPONSE = { data: null, error: null };

/**
 * Phil Insights API — Proactive AI analysis.
 * Service not yet deployed; returns safe no-op responses.
 */
export const philInsightsApi = {
  analyzeTrigger: async () => STUB_RESPONSE,
  weeklyDigest: async () => STUB_RESPONSE,
};

export default philInsightsApi;
