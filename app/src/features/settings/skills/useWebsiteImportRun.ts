/**
 * @module features/settings/skills/useWebsiteImportRun
 *
 * State for the website import control: detect the site, let the admin correct
 * it, run the GOVERNED scan, and report what actually happened.
 *
 * It calls `intelligenceApi.queueWebsiteImportProgramDrafts`, which stages one
 * `phil_work_items` row per candidate program at `pending_approval` and writes
 * no `nonprofit_programs` row. Nothing here approves anything; the human does
 * that from the pending-actions inbox.
 *
 * Reporting rule: the outcome text is derived from the run's own numbers. A run
 * that staged nothing says so. A repeat of a URL already scanned inside the
 * server's 7-day window says that too, because the server deduplicates by a
 * SHA-256 key and re-running is a no-op rather than a second import.
 */
import { useCallback, useEffect, useState } from 'react';
import { intelligenceApi } from '@api';
import type { WebsiteImportQueuedDrafts, WebsiteImportSiteSuggestion } from '@api';

export type WebsiteImportPhase = 'idle' | 'detecting' | 'running' | 'done' | 'error';

export interface WebsiteImportRunState {
  phase: WebsiteImportPhase;
  /** What the admin will scan; seeded from detection, editable. */
  url: string;
  setUrl: (next: string) => void;
  suggestion: WebsiteImportSiteSuggestion | null;
  /** Non-null only when detection or the run failed. */
  error: string | null;
  /** Non-null once a run has come back green. */
  result: WebsiteImportQueuedDrafts | null;
  detect: () => Promise<void>;
  run: () => Promise<void>;
  canRun: boolean;
}

/** One sentence a nonprofit staffer can act on, derived from the run itself. */
export function describeWebsiteImportResult(result: WebsiteImportQueuedDrafts): string {
  const { workItemCount, programsSeen, previouslyImportedAt } = result;
  if (workItemCount > 0) {
    const noun = workItemCount === 1 ? 'program draft' : 'program drafts';
    return `Staged ${workItemCount} ${noun} for your review. Nothing is saved until you approve it.`;
  }
  if (previouslyImportedAt) {
    return 'This site was already imported recently, so there was nothing new to stage. Any drafts from that run are still waiting for your review.';
  }
  if (programsSeen > 0) {
    return 'We read your site but could not turn anything into a program draft you could review. Nothing was saved.';
  }
  return 'We read your site and did not find programs to draft. Nothing was saved.';
}

export function useWebsiteImportRun(nonprofitId: string | undefined): WebsiteImportRunState {
  const [phase, setPhase] = useState<WebsiteImportPhase>('idle');
  const [url, setUrl] = useState('');
  const [suggestion, setSuggestion] = useState<WebsiteImportSiteSuggestion | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<WebsiteImportQueuedDrafts | null>(null);

  const detect = useCallback(async () => {
    if (!nonprofitId) return;
    setPhase('detecting');
    setError(null);
    const { suggestion: found, error: detectError } =
      await intelligenceApi.suggestWebsiteImportSite(nonprofitId);
    setSuggestion(found);
    if (found.suggestedUrl) setUrl(found.suggestedUrl);
    setError(detectError);
    setPhase(detectError ? 'error' : 'idle');
  }, [nonprofitId]);

  useEffect(() => {
    void detect();
  }, [detect]);

  const run = useCallback(async () => {
    if (!nonprofitId || !url.trim()) return;
    setPhase('running');
    setError(null);
    setResult(null);
    const outcome = await intelligenceApi.queueWebsiteImportProgramDrafts({
      nonprofitId,
      siteUrl: url,
    });
    if (!outcome.ok || !outcome.queued) {
      setError(outcome.error || 'Website import failed.');
      setPhase('error');
      return;
    }
    setResult(outcome.queued);
    setPhase('done');
  }, [nonprofitId, url]);

  return {
    phase,
    url,
    setUrl,
    suggestion,
    error,
    result,
    detect,
    run,
    canRun: Boolean(nonprofitId) && url.trim().length > 0 && phase !== 'running',
  };
}
