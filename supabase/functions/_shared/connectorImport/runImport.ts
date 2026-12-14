/**
 * One `connector_import` job: a bounded slice of vendor pages (Edge / Deno).
 *
 * Supports both `ImportPageSource` (Kindful) and `ChunkedConnectorSliceSource`
 * (Salesforce, Monday.com) via `runChunkedSlice.ts`. Honors `RateLimitRetryError`
 * (`429 Retry-After`) by checkpointing written pages and scheduling the
 * continuation job at `now + retryAfterMs`. No `any`, no em dashes.
 */

import type { PhilJob, PhilJobContext, PhilJobOutcome } from '../philJobs/types.ts';
import { connectorSyncRefusal } from '../connectorPlatform.ts';
import { isNotifyEnabled } from '../philNotify/notifyPolicy.ts';
import { evaluateCustodyWritePolicy, resolveConnectorCustodyMode } from './custodyPolicy.ts';
import type { ConnectorSyncThreadPostInput } from './postSyncArrivalToThread.ts';
import {
  failedNotice,
  importDedupeKey,
  inactiveConnectionNotice,
  missingKeyNotice,
  truncatedNotice,
  type NoticeText,
} from './notices.ts';
import { type ActiveImportRun, type HandOffExtras, walkChunkedSource } from './runChunkedSlice.ts';
import { walkKindful } from './runKindfulSlice.ts';
import { CONNECTOR_NAMES, connectorDisplayName } from './statusSentence.ts';
import {
  type ChunkedConnectorSliceSource,
  CONNECTOR_IMPORT_KIND,
  type ConnectorImportPayload,
  type ConnectorImportResult,
  type ConnectorImportStore,
  type ImportConnector,
  type ImportCounts,
  type ImportCursor,
  type ImportPageSource,
  parseImportPayload,
} from './types.ts';

export const PAGES_PER_JOB = 5;
export const WORK_WINDOW_MS = 20_000;

export interface ConnectorImportDeps {
  store: ConnectorImportStore;
  pages?: ImportPageSource;
  sources?: Partial<Record<string, ChunkedConnectorSliceSource>>;
  resolveSource?: (provider: ImportConnector) => ChunkedConnectorSliceSource | null;
  notifyEnabled?: () => boolean;
  postToThread?: (input: ConnectorSyncThreadPostInput) => Promise<void>;
  clock?: () => number;
  pagesPerJob?: number;
  workWindowMs?: number;
  maxPages?: number;
}

const fail = (error: string, retryable: boolean): PhilJobOutcome => ({
  kind: 'failed',
  error,
  retryable,
});

const message = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).slice(0, 300);

async function tell(
  deps: ConnectorImportDeps,
  job: PhilJob,
  payload: ConnectorImportPayload,
  runId: string | null,
  text: NoticeText,
  threadOpts: { error?: string | null } = {},
): Promise<void> {
  if (deps.postToThread) {
    try {
      await deps.postToThread({
        nonprofitId: job.nonprofit_id,
        userId: payload.requestedBy,
        provider: payload.connector,
        runId,
        customSummary: text.body,
        error: threadOpts.error ?? null,
        isScheduledSweep: payload.isScheduledSweep === true,
      });
    } catch (err) {
      console.warn('[connector-import] thread arrival not written', message(err));
    }
  }
  const rootJobId = payload.rootJobId ?? job.id;
  if (!(deps.notifyEnabled ?? isNotifyEnabled)()) return;
  try {
    await deps.store.insertNotice({
      nonprofitId: job.nonprofit_id,
      userId: payload.requestedBy,
      syncRunId: runId,
      dedupeKey: importDedupeKey(runId, rootJobId),
      ...text,
    });
  } catch (err) {
    console.warn('[connector-import] notice not written', message(err));
  }
}

function buildResult(
  run: ActiveImportRun,
  counts: ImportCounts,
  cursor: ImportCursor | null,
  extras: HandOffExtras = {},
): PhilJobOutcome {
  const out: ConnectorImportResult = {
    connector: run.payload.connector,
    syncRunId: run.runId,
    counts,
    continued: cursor !== null,
    cursor,
    ...(extras.sourceTotals ? { sourceTotals: extras.sourceTotals } : {}),
    ...(cursor?.sliceIndex !== undefined ? { sliceIndex: cursor.sliceIndex } : {}),
    ...(extras.estimatedSlices !== undefined ? { estimatedSlices: extras.estimatedSlices } : {}),
    ...(extras.quarantinedCount !== undefined ? { quarantinedCount: extras.quarantinedCount } : {}),
    ...(extras.reconciledAmount !== undefined ? { reconciledAmount: extras.reconciledAmount } : {}),
    ...(extras.retryAfterMs !== undefined ? { rateLimitedRetryAfterMs: extras.retryAfterMs } : {}),
  };
  return { kind: 'succeeded', result: out };
}

async function handOff(
  run: ActiveImportRun,
  counts: ImportCounts,
  cursor: ImportCursor,
  pages: number,
  extras: HandOffExtras = {},
): Promise<PhilJobOutcome> {
  const { store } = run.deps;
  const provider = run.payload.connector;
  const nextStep = (run.payload.step ?? 0) + 1;
  const payload: ConnectorImportPayload = {
    ...run.payload,
    syncRunId: run.runId,
    rootJobId: run.rootJobId,
    cursor,
    counts,
    pages,
    step: nextStep,
    ...(extras.sourceTotals ? { sourceTotals: extras.sourceTotals } : {}),
    ...(extras.estimatedSlices !== undefined ? { estimatedSlices: extras.estimatedSlices } : {}),
    ...(extras.quarantinedCount !== undefined ? { quarantinedCount: extras.quarantinedCount } : {}),
    ...(extras.reconciledAmount !== undefined ? { reconciledAmount: extras.reconciledAmount } : {}),
  };
  const endpointPart = cursor.endpointKey ? `:${cursor.endpointKey}:${cursor.taken ?? 0}` : '';
  const idempotencyKey =
    extras.retryAfterMs !== undefined
      ? `${provider}:${run.runId}:${cursor.phase}:${cursor.boardIndex ?? 0}:${cursor.page}${endpointPart}:rl:${nextStep}`
      : provider === 'kindful'
        ? `kindful:${run.runId}:${cursor.phase}:${cursor.page}`
        : `${provider}:${run.runId}:${cursor.phase}:${cursor.boardIndex ?? 0}:${cursor.page}:${cursor.cursor ?? '0'}${endpointPart}`;

  const queued = await store.enqueueContinuation({
    nonprofitId: run.job.nonprofit_id,
    userId: run.job.user_id || run.payload.requestedBy,
    payload,
    idempotencyKey,
    ...(extras.runAfter ? { runAfter: extras.runAfter } : {}),
  });
  if (queued === 'failed') return fail('could not queue the next import page', true);
  await store.recordProgress({
    runId: run.runId,
    rootJobId: run.rootJobId,
    provider,
    counts,
    cursor,
    sourceTotals: extras.sourceTotals,
    quarantined: extras.quarantined,
  });
  return buildResult(run, counts, cursor, extras);
}

async function stopRun(
  run: ActiveImportRun,
  counts: ImportCounts,
  reason: string,
  extras: HandOffExtras = {},
): Promise<PhilJobOutcome> {
  const provider = run.payload.connector;
  await run.deps.store.closeSyncRun({
    runId: run.runId,
    nonprofitId: run.job.nonprofit_id,
    connectorId: run.connectorId,
    provider,
    counts,
    error: reason,
    sourceTotals: extras.sourceTotals,
    quarantined: extras.quarantined,
    reconciledAmount: extras.reconciledAmount,
  });
  await tell(run.deps, run.job, run.payload, run.runId, failedNotice(reason, counts, provider), {
    error: reason,
  });
  return fail(reason, false);
}

async function truncateRun(
  run: ActiveImportRun,
  counts: ImportCounts,
  cursor: ImportCursor,
  maxPages: number,
  extras: HandOffExtras = {},
): Promise<PhilJobOutcome> {
  const provider = run.payload.connector;
  const label = CONNECTOR_NAMES[provider] ?? provider;
  const reason =
    `${label} import stopped at the ${maxPages.toLocaleString('en-US')}-page ceiling ` +
    'without reaching the end; the sync is incomplete';
  const checkpoint = { root_job_id: run.rootJobId, job_type: CONNECTOR_IMPORT_KIND, ...cursor };
  await run.deps.store.closeSyncRun({
    runId: run.runId,
    nonprofitId: run.job.nonprofit_id,
    connectorId: run.connectorId,
    provider,
    counts,
    error: reason,
    cursor: checkpoint,
    sourceTotals: extras.sourceTotals,
    quarantined: extras.quarantined,
    reconciledAmount: extras.reconciledAmount,
  });
  await tell(run.deps, run.job, run.payload, run.runId, truncatedNotice(counts, provider), {
    error: reason,
  });
  return fail(reason, false);
}

export async function runConnectorImport(
  ctx: PhilJobContext,
  deps: ConnectorImportDeps,
): Promise<PhilJobOutcome> {
  const { job } = ctx;
  const payload = parseImportPayload(job.payload);
  if (!payload) {
    return fail('connector_import payload needs valid connector and requestedBy', false);
  }

  const provider = payload.connector;
  const sliceSource = deps.sources?.[provider] ?? deps.resolveSource?.(provider) ?? undefined;
  if (!sliceSource && (provider !== 'kindful' || !deps.pages)) {
    return fail(`connector_import source is not configured for ${provider}`, false);
  }

  const label = CONNECTOR_NAMES[provider] ?? connectorDisplayName(provider);
  const connector = await deps.store.loadConnector(job.nonprofit_id, provider);
  const refusal = connectorSyncRefusal(connector);
  if (refusal || !connector) {
    const reason = refusal ?? 'no connector row';
    await tell(
      deps,
      job,
      payload,
      payload.syncRunId ?? null,
      inactiveConnectionNotice(reason, provider),
      { error: reason },
    );
    return fail(`${label} cannot sync: ${reason}`, false);
  }

  const custodyDecision = evaluateCustodyWritePolicy({
    custodyMode: resolveConnectorCustodyMode(connector.settings, provider),
    isScheduledSweep: payload.isScheduledSweep,
    forceOverwrite: payload.forceOverwrite,
  });
  if (custodyDecision.action === 'refuse_archived') {
    const reason = custodyDecision.reason ?? 'archived_source custody refuses automated sync';
    if (payload.syncRunId) {
      await deps.store.closeSyncRun({
        runId: payload.syncRunId,
        nonprofitId: job.nonprofit_id,
        connectorId: connector.id,
        provider,
        counts: payload.counts ?? { donors: 0, gifts: 0 },
        error: reason,
      });
    }
    await tell(
      deps,
      job,
      payload,
      payload.syncRunId ?? null,
      failedNotice(reason, payload.counts ?? { donors: 0, gifts: 0 }, provider),
      { error: reason },
    );
    return fail(reason, false);
  }

  const rootJobId = payload.rootJobId ?? job.id;
  const runId =
    payload.syncRunId ??
    (await deps.store.openSyncRun({
      nonprofitId: job.nonprofit_id,
      connectorId: connector.id,
      rootJobId,
      provider,
      sourceTotals: payload.sourceTotals,
    }));
  const run: ActiveImportRun = { job, payload, deps, connectorId: connector.id, runId, rootJobId };

  const callbacks = {
    handOff,
    stopRun,
    truncateRun,
    buildResult,
    tell: (text: NoticeText) => tell(deps, job, payload, runId, text),
  };
  const defaults = { pagesPerJob: PAGES_PER_JOB, workWindowMs: WORK_WINDOW_MS };

  if (sliceSource) {
    return await walkChunkedSource(run, sliceSource, ctx, callbacks, defaults);
  }

  const apiKey = await deps.store.loadApiKey(job.nonprofit_id, provider);
  if (!apiKey) {
    const reason = `no ${label} API key is saved for this workspace`;
    await deps.store.closeSyncRun({
      runId,
      nonprofitId: job.nonprofit_id,
      connectorId: connector.id,
      provider,
      counts: payload.counts ?? { donors: 0, gifts: 0 },
      error: reason,
    });
    await tell(deps, job, payload, runId, missingKeyNotice(provider), { error: reason });
    return fail(reason, false);
  }
  return await walkKindful(run, deps.pages!, apiKey, ctx, callbacks, defaults);
}
