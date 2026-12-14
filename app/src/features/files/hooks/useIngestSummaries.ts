import { useCallback, useEffect, useState } from 'react';
import { subscribeToIngestResults, type IngestSummary } from '@api';

/**
 * The queue of ingest results waiting to be shown.
 *
 * Bounded on purpose. An importer can finish twenty files in a minute, and
 * twenty stacked cards is not a notification, it is a wall. Newest first, oldest
 * dropped, because the older ones are already sitting in the Files window and
 * the point of the card is "this just happened".
 *
 * Deduped by file id, so a re-extraction replaces its own card rather than
 * queueing a second one behind it.
 */
export const MAX_VISIBLE_SUMMARIES = 3;

export function useIngestSummaries(nonprofitId: string) {
  const [summaries, setSummaries] = useState<IngestSummary[]>([]);

  useEffect(() => {
    if (!nonprofitId) return undefined;
    return subscribeToIngestResults(nonprofitId, (summary) => {
      setSummaries((prev) =>
        [summary, ...prev.filter((s) => s.workspaceFileId !== summary.workspaceFileId)].slice(
          0,
          MAX_VISIBLE_SUMMARIES,
        ),
      );
    });
  }, [nonprofitId]);

  const dismiss = useCallback((workspaceFileId: string) => {
    setSummaries((prev) => prev.filter((s) => s.workspaceFileId !== workspaceFileId));
  }, []);

  return { summaries, dismiss };
}
