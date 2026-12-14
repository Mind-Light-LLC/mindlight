import originalApi from '@api/client';
/**
 * Read the client LAZILY. This module sits on an import cycle
 * (client -> ApiClient -> usageTracker -> analytics -> client), so when the
 * graph is entered through @api/client the binding above is still in its
 * temporal dead zone while this module body runs; a module-scope read throws
 * and the whole app fails to mount. The Proxy defers the read to call time,
 * after the client has initialized, without touching any call site.
 */
const api = new Proxy({} as typeof originalApi, {
  get: (_target, prop) => Reflect.get(originalApi, prop),
});

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * ANALYTICS DOMAIN API
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Fire-and-forget analytics tracking.
 * This MUST NOT block UX; failures are swallowed.
 */

export const analyticsApi = {
  /**
   * Track an analytics event (fire-and-forget).
   */
  track: (eventName: any, props: any = {}) =>
    api.insert('analytics_events', {
      event_name: eventName,
      profile_id: props.profile_id ?? null,
      nonprofit_id: props.nonprofit_id ?? null,
      event_id: props.event_id ?? null,
      properties: props ?? {},
    }),

  /**
   * Increment pdf_exports_count in nonprofit_agent_usage.
   * Called by the fire-and-forget wrappers in @lib/usageTracker.
   */
  trackPdfExportUsage: (nonprofitId: string, pdfType: string) =>
    api.rpc('track_pdf_export', { np_id: nonprofitId, pdf_type: pdfType }),

  /**
   * Increment the upload counter and accumulate stored bytes for a nonprofit.
   */
  trackFileUploadUsage: (nonprofitId: string, fileBytes: number) =>
    api.rpc('track_file_upload', { np_id: nonprofitId, file_bytes: fileBytes }),
};

/**
 * Convenience function — same signature as the old src/api/analytics.js
 */
export const track = analyticsApi.track;
