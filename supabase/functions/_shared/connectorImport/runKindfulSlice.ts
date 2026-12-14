/**
 * Kindful legacy page-number slice walker (`ImportPageSource`), kept modular
 * beside `runChunkedSlice.ts` so `runImport.ts` stays focused on run lifecycle,
 * custody enforcement, and handoff orchestration. No `any`, no em dashes.
 */

import type { PhilJobContext, PhilJobOutcome } from '../philJobs/types.ts';
import { MAX_CHUNKED_PAGES } from '../connectors/runtime/paging.ts';
import { KindfulAuthError } from './kindfulPages.ts';
import { finishedNotice, type NoticeText } from './notices.ts';
import { contactRowsForPage, donorIdsForPage, giftRowsForPage } from './rows.ts';
import type { ActiveImportRun, HandOffExtras } from './runChunkedSlice.ts';
import {
  ConnectorAuthError,
  type ImportCounts,
  type ImportCursor,
  type ImportPageSource,
  RateLimitRetryError,
} from './types.ts';

export interface KindfulSliceCallbacks {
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
  tell: (text: NoticeText) => Promise<void>;
}

const fail = (error: string, retryable: boolean): PhilJobOutcome => ({
  kind: 'failed',
  error,
  retryable,
});

const message = (err: unknown): string =>
  (err instanceof Error ? err.message : String(err)).slice(0, 300);

const isAuthRefusal = (err: unknown): boolean =>
  err instanceof KindfulAuthError || err instanceof ConnectorAuthError;

function advanceKindful(cursor: ImportCursor, next: number | null): ImportCursor | null {
  if (next !== null) return { phase: cursor.phase, page: next };
  return cursor.phase === 'contacts' ? { phase: 'transactions', page: 0 } : null;
}

async function writeKindfulPage(
  run: ActiveImportRun,
  cursor: ImportCursor,
  records: unknown[],
  counts: ImportCounts,
  now: string,
): Promise<ImportCounts> {
  const { store } = run.deps;
  const nonprofitId = run.job.nonprofit_id;
  const ctx = { nonprofitId, connectorId: run.connectorId, runId: run.runId, now };
  if (cursor.phase === 'contacts') {
    const page = contactRowsForPage(records, ctx);
    const known = page.externalIds.length
      ? await store.findContacts(nonprofitId, run.connectorId, page.externalIds)
      : [];
    if (page.rows.length) await store.writeContacts(nonprofitId, page.rows, known);
    return { donors: counts.donors + page.rows.length, gifts: counts.gifts };
  }
  const donorIds = donorIdsForPage(records);
  const known = donorIds.length
    ? await store.findContacts(nonprofitId, run.connectorId, donorIds)
    : [];
  const rows = giftRowsForPage(records, ctx, known);
  if (rows.length) await store.writeGifts(rows);
  return { donors: counts.donors, gifts: counts.gifts + rows.length };
}

export async function walkKindful(
  run: ActiveImportRun,
  pageSource: ImportPageSource,
  apiKey: string,
  ctx: PhilJobContext,
  cb: KindfulSliceCallbacks,
  defaults: { pagesPerJob: number; workWindowMs: number },
): Promise<PhilJobOutcome> {
  const { deps } = run;
  const clock = deps.clock ?? (() => Date.now());
  const started = clock();
  const limit = deps.pagesPerJob ?? defaults.pagesPerJob;
  const window = deps.workWindowMs ?? defaults.workWindowMs;
  const maxPages = deps.maxPages ?? MAX_CHUNKED_PAGES;
  let cursor: ImportCursor | null = run.payload.cursor ?? { phase: 'contacts', page: 0 };
  let counts: ImportCounts = run.payload.counts ?? { donors: 0, gifts: 0 };
  let pages = run.payload.pages ?? 0;
  let done = 0;
  try {
    while (
      cursor &&
      pages < maxPages &&
      done < limit &&
      clock() - started < window &&
      !ctx.signal.aborted
    ) {
      const page = await pageSource.fetchPage(cursor.phase, cursor.page, apiKey, ctx.signal);
      counts = await writeKindfulPage(run, cursor, page.records, counts, ctx.now().toISOString());
      done += 1;
      pages += 1;
      cursor = advanceKindful(cursor, page.next);
      await ctx.reportProgress({ done, total: limit, message: `Imported ${done} page(s)` });
    }
  } catch (err) {
    if (err instanceof RateLimitRetryError && cursor) {
      const runAfter = new Date(ctx.now().getTime() + err.retryAfterMs).toISOString();
      return await cb.handOff(run, counts, cursor, pages, {
        runAfter,
        retryAfterMs: err.retryAfterMs,
      });
    }
    const reason = message(err);
    if (isAuthRefusal(err)) return await cb.stopRun(run, counts, reason);
    if (done > 0 && cursor) return await cb.handOff(run, counts, cursor, pages);
    if (run.job.attempts >= run.job.max_attempts) return await cb.stopRun(run, counts, reason);
    return fail(reason, true);
  }
  if (cursor && pages >= maxPages) return await cb.truncateRun(run, counts, cursor, maxPages);
  if (cursor) return await cb.handOff(run, counts, cursor, pages);
  await deps.store.closeSyncRun({
    runId: run.runId,
    nonprofitId: run.job.nonprofit_id,
    connectorId: run.connectorId,
    provider: 'kindful',
    counts,
    error: null,
  });
  await cb.tell(finishedNotice(counts, 'kindful'));
  return cb.buildResult(run, counts, null);
}
