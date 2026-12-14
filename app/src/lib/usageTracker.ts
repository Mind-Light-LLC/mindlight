/**
 * ═══════════════════════════════════════════════════════════════════════════
 * NONPROFIT USAGE TRACKER
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Lightweight, fire-and-forget usage tracking for nonprofit platform activity.
 * All tracking is done internally via Supabase — no external analytics needed.
 *
 * Tracks:
 *   - PDF exports (donation receipts, financial reports, grant apps, etc.)
 *   - File uploads (with byte-size accumulation)
 *   - AI queries (handled server-side via RPC, not here)
 *   - Grant writes (handled server-side via RPC, not here)
 */

import { analyticsApi } from '@api/domains/analytics';

/**
 * Track a PDF export event for a nonprofit.
 * Increments pdf_exports_count in nonprofit_agent_usage.
 *
 * @param {string} nonprofitId - The nonprofit UUID
 * @param {string} pdfType - Type of PDF (e.g., 'donation_receipt', 'financial_report')
 */
export function trackPdfExport(nonprofitId: string | null | undefined, pdfType: string): void {
  if (!nonprofitId) return;

  Promise.resolve(analyticsApi.trackPdfExportUsage(nonprofitId, pdfType)).then(
    undefined,
    (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[UsageTracker] PDF export tracking failed:', message);
    },
  );
}

/**
 * Track a file upload and accumulate storage bytes for a nonprofit.
 *
 * @param {string} nonprofitId - The nonprofit UUID
 * @param {number} fileBytes - Size of the uploaded file in bytes
 */
export function trackFileUpload(nonprofitId: string | null | undefined, fileBytes: number): void {
  if (!nonprofitId || !fileBytes) return;

  Promise.resolve(analyticsApi.trackFileUploadUsage(nonprofitId, fileBytes)).then(
    undefined,
    (err: unknown) => {
      const message = err instanceof Error ? err.message : String(err);
      console.warn('[UsageTracker] File upload tracking failed:', message);
    },
  );
}
