import React from 'react';
import { useIngestSummaries } from '../hooks/useIngestSummaries';
import { IngestSummaryStack } from './IngestSummaryCard';

/**
 * Mounts the ingest cards for the whole workspace.
 *
 * It lives beside the Files window rather than inside it, and that placement is
 * the point: ingest finishes seconds after the upload dialog closes, and by then
 * the user has usually moved on to another tab. A card that only rendered inside
 * the Files window would be invisible exactly when it has something to say.
 *
 * Renders nothing until a result arrives, so the cost when idle is one realtime
 * subscription and no DOM.
 */
export function IngestSummaryHost({ nonprofitId }: { nonprofitId: string }) {
  const { summaries, dismiss } = useIngestSummaries(nonprofitId);
  if (summaries.length === 0) return null;
  return <IngestSummaryStack summaries={summaries} onDismiss={dismiss} />;
}
