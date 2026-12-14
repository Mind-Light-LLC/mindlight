/**
 * Record what the runner sent back (cell G4). Edge / Deno. No `any`, no em dashes.
 *
 *   1. Scrub the credential out of everything (runnerClient.ts scrubSecrets).
 *   2. Append every step to `phil_browser_steps`; save steps link to the
 *      governed receipt.
 *   3. Draft: stamp the governed action `executed` with a receipt hash when a
 *      save step succeeded (and mark the approved item executed, which emits
 *      `phil_work_item.executed` to the outbox), else settle it `failed`.
 *   4. Handoff: a "ready for your click" work item for the approver.
 *   5. Answers: memory candidates with provenance, never trusted facts.
 *   6. One result notice to the person who asked.
 *
 * In draft mode a write failure here is never retried (a retry would call the
 * runner again and could save a second draft): it ends the job failed, with the
 * step count logged.
 */

import type { PhilJobContext, PhilJobOutcome } from '../philJobs/types.ts';
import type { BrowserTaskDeps } from './deps.ts';
import { draftReceipt, type GovernedDraftInsert } from './governed.ts';
import { buildMemoryCandidates, provenanceFor } from './memory.ts';
import { type BrowserNotice, resultNotice } from './notices.ts';
import { buildHandoffItem, buildStepRows } from './records.ts';
import { RunnerCallError, scrubSecrets } from './runnerClient.ts';
import type {
  BrowserTaskPayload,
  PortalCredential,
  PortalRow,
  RunnerResponse,
  SiteRow,
} from './types.ts';

/** Write one notice; queue delivery when it needs the person. Never throws. */
export async function sendNotice(
  deps: BrowserTaskDeps,
  nonprofitId: string,
  notice: BrowserNotice,
): Promise<void> {
  try {
    const id = await deps.store.insertNotice(nonprofitId, notice);
    if (id && notice.urgency !== 'info') await deps.deliverNotice(nonprofitId, notice.userId, id);
  } catch (err) {
    deps.log('notice_failed', { error: err instanceof Error ? err.name : 'unknown' });
  }
}

export interface DraftReceiptRef {
  id: string;
  row: GovernedDraftInsert;
  workItemId: string;
}

export interface RunContext {
  deps: BrowserTaskDeps;
  ctx: PhilJobContext;
  task: BrowserTaskPayload;
  site: SiteRow;
  portal: PortalRow;
  sessionId: string;
  credential: PortalCredential | null;
  receipt: DraftReceiptRef | null;
}

async function settleFailedDraft(run: RunContext, reason: string): Promise<void> {
  if (!run.receipt) return;
  try {
    await run.deps.store.settleDraftAction(run.receipt.id, { status: 'failed', reason });
  } catch (err) {
    run.deps.log('draft_settle_failed', { error: err instanceof Error ? err.name : 'unknown' });
  }
}

/** The runner could not be reached or answered badly. */
async function recordCallFailure(run: RunContext, err: RunnerCallError): Promise<PhilJobOutcome> {
  const { deps, ctx, portal } = run;
  const draftMode = run.receipt !== null;
  deps.log('runner_call_failed', { job_id: ctx.job.id, code: err.code, http: err.httpStatus });
  await settleFailedDraft(run, err.code);
  await sendNotice(
    deps,
    ctx.job.nonprofit_id,
    resultNotice({
      userId: ctx.job.user_id,
      jobId: ctx.job.id,
      portal,
      status: 'runner_unavailable',
      saved: false,
      candidates: 0,
      handoffItemId: null,
    }),
  );
  const retryable = !draftMode && err.code !== 'runner_not_configured';
  return { kind: 'failed', error: err.code, retryable };
}

async function stampDraft(run: RunContext, saved: boolean, status: string): Promise<void> {
  const { deps, receipt, ctx, sessionId } = run;
  if (!receipt) return;
  if (!saved) {
    await settleFailedDraft(run, `no_draft_saved:${status}`);
    return;
  }
  const executedAt = ctx.now().toISOString();
  const receiptHash = await deps.hash(draftReceipt(receipt.row, sessionId, executedAt));
  await deps.store.settleDraftAction(receipt.id, {
    status: 'executed',
    executedAt,
    receiptHash,
    remoteReferenceId: sessionId,
    acknowledgement: { sessionId, workItemId: receipt.workItemId, runnerStatus: status },
  });
  await deps.store.markDraftExecuted(
    ctx.job.nonprofit_id,
    receipt.workItemId,
    executedAt,
    'Draft saved on the portal. Open it and click Submit yourself.',
  );
}

async function recordResponse(run: RunContext, raw: RunnerResponse): Promise<PhilJobOutcome> {
  const { deps, ctx, task, site, portal, sessionId } = run;
  const { job } = ctx;
  const response = scrubSecrets(raw, run.credential);
  const steps = buildStepRows(response.steps, {
    nonprofitId: job.nonprofit_id,
    siteId: site.id,
    jobId: job.id,
    sessionId,
    governedActionId: run.receipt?.id ?? null,
  });
  const written = steps.length > 0 ? await deps.store.insertSteps(steps) : 0;
  const saved =
    run.receipt !== null &&
    response.steps.some((s) => s.action === 'save_draft' && s.outcome === 'ok');
  await stampDraft(run, saved, response.status);

  let handoffItemId: string | null = null;
  if (response.status === 'handoff' && response.handoff) {
    const now = ctx.now();
    const route = await deps.resolveRoute({
      nonprofitId: job.nonprofit_id,
      requestedBy: job.user_id,
      approverRole: portal.approver_role,
      now,
    });
    handoffItemId = await deps.itemIdFor(`phil_browser_handoff:${sessionId}`);
    await deps.store.insertWorkItem(
      buildHandoffItem({
        id: handoffItemId,
        nonprofitId: job.nonprofit_id,
        jobId: job.id,
        requestedBy: job.user_id,
        task,
        site,
        portal,
        now,
        sessionId,
        handoff: response.handoff,
        route: route.kind === 'refused' ? { kind: 'unrouted' } : route,
      }),
    );
  }

  let candidates = 0;
  const observedAt = ctx.now().toISOString();
  const drafts = buildMemoryCandidates({
    answer: response.answer,
    answerKeys: task.answerKeys,
    nonprofitId: job.nonprofit_id,
    profileId: job.user_id,
    portal,
    provenance: provenanceFor(response.steps, portal, observedAt),
    jobId: job.id,
    sessionId,
    fingerprint: (text) => text,
  });
  if (drafts.length > 0) {
    try {
      const rows = await Promise.all(
        drafts.map(async (r) => ({ ...r, fingerprint: await deps.hash(r.fingerprint) })),
      );
      candidates = await deps.store.insertMemoryCandidates(rows);
    } catch (err) {
      deps.log('memory_candidates_failed', { error: err instanceof Error ? err.name : 'unknown' });
    }
  }

  let canonicalCommitted = 0;
  let canonicalCounts: Record<string, number> = {};
  if (response.status === 'done' && response.answer && deps.ingestTables) {
    try {
      const ingested = await deps.ingestTables({
        nonprofitId: job.nonprofit_id,
        portalKey: portal.portal_key,
        connectorId: site.credential_ref,
        jobId: job.id,
        sessionId,
        answer: response.answer,
        observedAt,
      });
      canonicalCommitted = ingested.recordsCommitted;
      canonicalCounts = ingested.countsByObject;
      if (ingested.errors.length > 0) {
        deps.log('table_ingest_partial', {
          job_id: job.id,
          committed: ingested.recordsCommitted,
          errors: ingested.errors.length,
        });
      }
    } catch (err) {
      deps.log('table_ingest_failed', {
        job_id: job.id,
        error: err instanceof Error ? err.name : 'unknown',
      });
    }
  }

  await sendNotice(
    deps,
    job.nonprofit_id,
    resultNotice({
      userId: job.user_id,
      jobId: job.id,
      portal,
      status: response.status,
      saved,
      candidates,
      handoffItemId,
    }),
  );
  deps.log('finished', {
    job_id: job.id,
    status: response.status,
    steps: written,
    dropped: response.droppedSteps,
    saved,
    candidates,
    canonical_committed: canonicalCommitted,
    handoff: handoffItemId !== null,
  });
  const result = {
    status: response.status,
    session_id: sessionId,
    steps: written,
    dropped_steps: response.droppedSteps,
    saved,
    memory_candidates: candidates,
    canonical_committed: canonicalCommitted,
    canonical_counts: canonicalCounts,
    handoff_work_item_id: handoffItemId,
    governed_action_id: run.receipt?.id ?? null,
    usage: response.usage,
  };
  if (response.status === 'done' || response.status === 'handoff')
    return { kind: 'succeeded', result };
  const retryable = run.receipt === null && response.status === 'error';
  return { kind: 'failed', error: `runner_${response.status}`, retryable };
}

export async function recordRun(
  run: RunContext,
  response: RunnerResponse | RunnerCallError,
): Promise<PhilJobOutcome> {
  if (response instanceof RunnerCallError) return await recordCallFailure(run, response);
  if (run.receipt === null) return await recordResponse(run, response);
  try {
    return await recordResponse(run, response);
  } catch (err) {
    run.deps.log('record_failed', {
      job_id: run.ctx.job.id,
      error: err instanceof Error ? err.name : 'unknown',
      steps: response.steps.length,
    });
    return { kind: 'failed', error: 'record_failed_after_runner', retryable: false };
  }
}
