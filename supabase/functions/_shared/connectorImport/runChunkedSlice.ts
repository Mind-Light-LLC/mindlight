/**
 * Chunked slice execution engine for multi-provider 200k-row `connector_import`
 * runs (`salesforce`, `monday`). Separated from `runImport.ts` to keep both
 * modules under 260 lines. No `any`. No em dashes.
 */

import type { PhilJob, PhilJobContext, PhilJobOutcome } from '../philJobs/types.ts';
import { MAX_CHUNKED_PAGES } from '../connectors/runtime/paging.ts';
import { KindfulAuthError } from './kindfulPages.ts';
import { finishedNotice } from './notices.ts';
import type { ConnectorImportDeps } from './runImport.ts';
import {
  type ChunkedConnectorSliceSource,
  CONNECTOR_IMPORT_KIND,
  ConnectorAuthError,
  type ConnectorImportPayload,
  type ImportCounts,
  type ImportCursor,
  initialPhaseForConnector,
  type QuarantinedRecord,
  RateLimitRetryError,
} from './types.ts';

export interface ActiveImportRun {
  job: PhilJob;
  payload: ConnectorImportPayload;
  deps: ConnectorImportDeps;
  connectorId: string;
  runId: string;
  rootJobId: string;
}

export interface HandOffExtras {
  runAfter?: string;
  retryAfterMs?: number;
  sourceTotals?: Record<string, number>;
  estimatedSlices?: number | null;
  quarantined?: QuarantinedRecord[];
  quarantinedCount?: number;
  reconciledAmount?: number | null;
}

export interface RunCallbacks {
  handOff: (
    run: ActiveImportRun,
    counts: ImportCounts,
    cursor: ImportCursor,
    pages: number,
    extras?: HandOffExtras,
  ) => Promise<PhilJobOutcome>;
  stopRun: (
    run: ActiveImportRun,
    counts: ImportCounts,
    reason: string,
    extras?: HandOffExtras,
  ) => Promise<PhilJobOutcome>;
  truncateRun: (
    run: ActiveImportRun,
    counts: ImportCounts,
    cursor: ImportCursor,
    maxPages: number,
    extras?: HandOffExtras,
  ) => Promise<PhilJobOutcome>;
  buildResult: (
    run: ActiveImportRun,
    counts: ImportCounts,
    cursor: ImportCursor | null,
    extras?: HandOffExtras,
  ) => PhilJobOutcome;
  tell: (text: { title: string; body: string }) => Promise<void>;
}

const isAuthRefusal = (err: unknown): boolean =>
  err instanceof KindfulAuthError || err instanceof ConnectorAuthError;

const errMessage = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).slice(0, 300);

function mergeCounts(base: ImportCounts, delta: Partial<ImportCounts>): ImportCounts {
  const next: ImportCounts = {
    donors: base.donors + (delta.donors ?? 0),
    gifts: base.gifts + (delta.gifts ?? 0),
  };
  if (base.campaigns !== undefined || delta.campaigns !== undefined) {
    next.campaigns = (base.campaigns ?? 0) + (delta.campaigns ?? 0);
  }
  if (base.grants !== undefined || delta.grants !== undefined) {
    next.grants = (base.grants ?? 0) + (delta.grants ?? 0);
  }
  if (base.items !== undefined || delta.items !== undefined) {
    next.items = (base.items ?? 0) + (delta.items ?? 0);
  }
  if (base.accounts !== undefined || delta.accounts !== undefined) {
    next.accounts = (base.accounts ?? 0) + (delta.accounts ?? 0);
  }
  if (base.transactions !== undefined || delta.transactions !== undefined) {
    next.transactions = (base.transactions ?? 0) + (delta.transactions ?? 0);
  }
  return next;
}

export async function walkChunkedSource(
  run: ActiveImportRun,
  sliceSource: ChunkedConnectorSliceSource,
  ctx: PhilJobContext,
  cb: RunCallbacks,
  defaults: { pagesPerJob: number; workWindowMs: number },
): Promise<PhilJobOutcome> {
  const { deps } = run;
  const provider = run.payload.connector;
  const clock = deps.clock ?? (() => Date.now());
  const started = clock();
  const limit = deps.pagesPerJob ?? defaults.pagesPerJob;
  const window = deps.workWindowMs ?? defaults.workWindowMs;
  const maxPages = deps.maxPages ?? MAX_CHUNKED_PAGES;

  const sliceIndex = run.payload.step ?? 0;
  let sourceTotals = run.payload.sourceTotals ?? run.payload.cursor?.sourceTotals;
  let estimatedSlices = run.payload.estimatedSlices ?? run.payload.cursor?.estimatedSlices ?? null;
  let quarantinedCount = run.payload.quarantinedCount ?? run.payload.cursor?.quarantinedCount ?? 0;
  let reconciledAmount = run.payload.reconciledAmount ?? run.payload.cursor?.reconciledAmount ?? 0;
  const sliceQuarantined: QuarantinedRecord[] = [];

  let cursor: ImportCursor | null = run.payload.cursor ?? {
    phase: initialPhaseForConnector(provider),
    page: 0,
    cursor: null,
    sliceIndex,
  };
  let counts: ImportCounts = run.payload.counts ?? { donors: 0, gifts: 0 };
  let pages = run.payload.pages ?? 0;
  let done = 0;

  try {
    if (!sourceTotals && sliceSource.fetchManifest) {
      const manifest = await sliceSource.fetchManifest({
        nonprofitId: run.job.nonprofit_id,
        connectorId: run.connectorId,
        signal: ctx.signal,
      });
      sourceTotals = manifest.sourceTotals;
      estimatedSlices = manifest.estimatedSlices;
    }

    while (
      cursor &&
      pages < maxPages &&
      done < limit &&
      clock() - started < window &&
      !ctx.signal.aborted
    ) {
      const outcome = await sliceSource.processPage({
        nonprofitId: run.job.nonprofit_id,
        connectorId: run.connectorId,
        runId: run.runId,
        cursor,
        nowIso: ctx.now().toISOString(),
        signal: ctx.signal,
        forceOverwrite: run.payload.forceOverwrite,
        isScheduledSweep: run.payload.isScheduledSweep,
      });
      if (!sourceTotals && outcome.sourceTotals) sourceTotals = outcome.sourceTotals;
      if (estimatedSlices === null && outcome.estimatedSlices !== undefined) {
        estimatedSlices = outcome.estimatedSlices;
      }
      counts = mergeCounts(counts, outcome.countsDelta);
      if (outcome.amountDelta) {
        reconciledAmount = Math.round((reconciledAmount + outcome.amountDelta) * 100) / 100;
      }
      if (outcome.quarantined.length > 0) {
        sliceQuarantined.push(...outcome.quarantined);
        quarantinedCount += outcome.quarantined.length;
      }
      done += 1;
      pages += 1;
      cursor = outcome.nextCursor
        ? {
            ...outcome.nextCursor,
            sliceIndex: sliceIndex + 1,
            estimatedSlices,
            quarantinedCount,
            reconciledAmount,
            ...(sourceTotals ? { sourceTotals } : {}),
          }
        : null;
      await ctx.reportProgress({
        done,
        total: limit,
        message: `Imported ${done} ${provider} page(s) in slice ${sliceIndex + 1}`,
      });
    }
  } catch (err) {
    const extras: HandOffExtras = {
      sourceTotals,
      estimatedSlices,
      quarantined: sliceQuarantined,
      quarantinedCount,
      reconciledAmount,
    };
    if (err instanceof RateLimitRetryError && cursor) {
      const runAfter = new Date(ctx.now().getTime() + err.retryAfterMs).toISOString();
      const delayedCursor: ImportCursor = {
        ...cursor,
        sliceIndex: sliceIndex + 1,
        estimatedSlices,
        quarantinedCount,
        reconciledAmount,
        ...(sourceTotals ? { sourceTotals } : {}),
      };
      return await cb.handOff(run, counts, delayedCursor, pages, {
        ...extras,
        runAfter,
        retryAfterMs: err.retryAfterMs,
      });
    }
    const reason = errMessage(err);
    if (isAuthRefusal(err)) return await cb.stopRun(run, counts, reason, extras);
    if (done > 0 && cursor) {
      const resumeCursor: ImportCursor = {
        ...cursor,
        sliceIndex: sliceIndex + 1,
        estimatedSlices,
        quarantinedCount,
        reconciledAmount,
        ...(sourceTotals ? { sourceTotals } : {}),
      };
      return await cb.handOff(run, counts, resumeCursor, pages, extras);
    }
    if (run.job.attempts >= run.job.max_attempts)
      return await cb.stopRun(run, counts, reason, extras);
    return { kind: 'failed', error: reason, retryable: true };
  }

  const extras: HandOffExtras = {
    sourceTotals,
    estimatedSlices,
    quarantined: sliceQuarantined,
    quarantinedCount,
    reconciledAmount,
  };
  if (cursor && pages >= maxPages)
    return await cb.truncateRun(run, counts, cursor, maxPages, extras);
  if (cursor) return await cb.handOff(run, counts, cursor, pages, extras);

  const finalCheckpoint: Record<string, unknown> = {
    root_job_id: run.rootJobId,
    job_type: CONNECTOR_IMPORT_KIND,
    connector: provider,
    phase: 'completed',
    page: pages,
    cursor: null,
    slice_index: sliceIndex + 1,
    estimated_slices: estimatedSlices,
    quarantined_count: quarantinedCount,
    reconciled_amount: reconciledAmount,
  };
  await deps.store.closeSyncRun({
    runId: run.runId,
    nonprofitId: run.job.nonprofit_id,
    connectorId: run.connectorId,
    provider,
    counts,
    error: null,
    cursor: finalCheckpoint,
    sourceTotals,
    quarantined: sliceQuarantined,
    reconciledAmount,
  });
  await cb.tell(finishedNotice(counts, provider));
  return cb.buildResult(run, counts, null, extras);
}
