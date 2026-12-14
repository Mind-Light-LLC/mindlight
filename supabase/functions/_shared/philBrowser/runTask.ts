/**
 * Run one `browser_task` job (cell G4). Edge / Deno. No `any`, no em dashes.
 *
 * Order, and why:
 *   1. Flag, payload, site, portal, mode ceilings, start URL: refusals that read
 *      nothing secret and cost nothing.
 *   2. Draft mode only: the named approval. No approved work item yet means one
 *      is created for the portal's approver role and the job parks in
 *      `awaiting_approval`; the approver's decision resumes it (resume.ts).
 *   3. Plan metering, then the vault credential, then (draft) the governed
 *      record, born `approved` BEFORE anything is typed. If it cannot be
 *      recorded, nothing runs.
 *   4. The runner, then recordRun.ts writes what came back.
 *
 * Retries: a pre-runner read failure throws (the worker retries). Once the
 * runner has been called in draft mode no failure is retried, because a second
 * call could save a second draft; read mode retries runner errors.
 */

import type { PhilJob, PhilJobContext, PhilJobOutcome } from '../philJobs/types.ts';
import type { BrowserTaskDeps } from './deps.ts';
import { buildGovernedDraft } from './governed.ts';
import { checkSiteAndPortal, evaluateDraftApproval, parsePayload } from './guards.ts';
import { awaitingApprovalNotice, refusalNotice } from './notices.ts';
import { buildDraftApprovalItem } from './records.ts';
import { type DraftReceiptRef, recordRun, sendNotice } from './recordRun.ts';
import { RunnerCallError } from './runnerClient.ts';
import type {
  BrowserTaskPayload,
  FieldMap,
  PortalCredential,
  PortalRow,
  RefusalCode,
  RunnerRequest,
  RunnerResponse,
  SiteRow,
} from './types.ts';

const failed = (error: string, retryable: boolean): PhilJobOutcome => ({
  kind: 'failed',
  error,
  retryable,
});

async function refuse(
  deps: BrowserTaskDeps,
  job: PhilJob,
  code: RefusalCode,
): Promise<PhilJobOutcome> {
  deps.log('refused', { job_id: job.id, code });
  await sendNotice(deps, job.nonprofit_id, refusalNotice(job.user_id, job.id, code));
  return failed(`refused:${code}`, false);
}

type DraftStage =
  | {
      kind: 'run';
      fieldMap: FieldMap;
      goal: string;
      workItemId: string;
      approvedBy: string;
      approvedAt: string;
    }
  | { kind: 'outcome'; outcome: PhilJobOutcome };

/** Draft mode: the approval gate, which may create the item and park the job. */
async function draftStage(
  deps: BrowserTaskDeps,
  ctx: PhilJobContext,
  task: BrowserTaskPayload,
  site: SiteRow,
  portal: PortalRow,
): Promise<DraftStage> {
  const { job } = ctx;
  if (!task.workItemId) {
    const now = ctx.now();
    const route = await deps.resolveRoute({
      nonprofitId: job.nonprofit_id,
      requestedBy: job.user_id,
      approverRole: portal.approver_role,
      now,
    });
    if (route.kind === 'refused')
      return { kind: 'outcome', outcome: await refuse(deps, job, route.code) };
    const id = await deps.itemIdFor(`phil_browser_draft:${job.id}`);
    await deps.store.insertWorkItem(
      buildDraftApprovalItem({
        id,
        nonprofitId: job.nonprofit_id,
        jobId: job.id,
        requestedBy: job.user_id,
        task,
        site,
        portal,
        route,
        now,
      }),
    );
    await sendNotice(
      deps,
      job.nonprofit_id,
      awaitingApprovalNotice(job.user_id, job.id, id, portal),
    );
    deps.log('awaiting_approval', {
      job_id: job.id,
      work_item_id: id,
      routed: route.kind === 'routed',
    });
    return {
      kind: 'outcome',
      outcome: {
        kind: 'awaiting_approval',
        result: { work_item_id: id, routed: route.kind === 'routed' },
      },
    };
  }
  const item = await deps.store.loadWorkItem(job.nonprofit_id, task.workItemId);
  if (!item) return { kind: 'outcome', outcome: await refuse(deps, job, 'approval_not_found') };
  const gate = evaluateDraftApproval(item, task, job.nonprofit_id, portal);
  if (gate.kind === 'pending') {
    return {
      kind: 'outcome',
      outcome: { kind: 'awaiting_approval', result: { work_item_id: item.id, routed: true } },
    };
  }
  if (gate.kind === 'refused')
    return { kind: 'outcome', outcome: await refuse(deps, job, gate.code) };
  return {
    kind: 'run',
    fieldMap: gate.fieldMap,
    goal: gate.goal,
    workItemId: item.id,
    approvedBy: gate.approvedBy,
    approvedAt: gate.approvedAt,
  };
}

/** Record the governed draft before the runner types anything. Null refuses. */
async function openDraftReceipt(
  deps: BrowserTaskDeps,
  job: PhilJob,
  task: BrowserTaskPayload,
  site: SiteRow,
  portal: PortalRow,
  draft: Extract<DraftStage, { kind: 'run' }>,
): Promise<DraftReceiptRef | RefusalCode> {
  const row = buildGovernedDraft({
    nonprofitId: job.nonprofit_id,
    workItemId: draft.workItemId,
    approvedBy: draft.approvedBy,
    approvedAt: draft.approvedAt,
    site,
    portal,
    task,
    fieldKeys: Object.keys(draft.fieldMap),
  });
  try {
    const stored = await deps.store.recordDraftAction(row);
    if (stored.status === 'executed') return 'already_saved';
    if (stored.status !== 'approved') return 'draft_receipt_unavailable';
    return { id: stored.id, row, workItemId: draft.workItemId };
  } catch (err) {
    deps.log('draft_receipt_failed', {
      job_id: job.id,
      error: err instanceof Error ? err.name : 'unknown',
    });
    return 'draft_receipt_unavailable';
  }
}

export async function runBrowserTask(
  deps: BrowserTaskDeps,
  ctx: PhilJobContext,
): Promise<PhilJobOutcome> {
  const { job } = ctx;
  if (!deps.enabled()) return failed('refused:browser_jobs_disabled', false);
  const parsed = parsePayload(job.payload);
  if (!parsed.ok) return await refuse(deps, job, parsed.code);
  const task = parsed.value;

  const site = await deps.store.loadSite(job.nonprofit_id, task.siteId);
  const portal = site ? await deps.store.loadPortal(site.portal_key) : null;
  const checked = checkSiteAndPortal(task, site, portal);
  if (!checked.ok) return await refuse(deps, job, checked.code);

  let draft: Extract<DraftStage, { kind: 'run' }> | null = null;
  if (task.mode === 'draft') {
    const stage = await draftStage(deps, ctx, task, checked.value.site, checked.value.portal);
    if (stage.kind === 'outcome') return stage.outcome;
    draft = stage;
  }

  const metered = await deps.meter({ nonprofitId: job.nonprofit_id, actorId: job.user_id });
  if (!metered.allowed) return await refuse(deps, job, 'plan_limit_reached');

  let credential: PortalCredential | null = null;
  if (checked.value.site.credential_ref) {
    const resolved = await deps.resolveCredential({
      nonprofitId: job.nonprofit_id,
      credentialRef: checked.value.site.credential_ref,
      portal: checked.value.portal,
    });
    if (!resolved.ok) return await refuse(deps, job, resolved.code);
    credential = resolved.credential;
  }

  let receipt: DraftReceiptRef | null = null;
  if (draft) {
    const opened = await openDraftReceipt(
      deps,
      job,
      task,
      checked.value.site,
      checked.value.portal,
      draft,
    );
    if (typeof opened === 'string') return await refuse(deps, job, opened);
    receipt = opened;
  }

  const sessionId = deps.newSessionId();
  const request: RunnerRequest = {
    job_id: job.id,
    nonprofit_id: job.nonprofit_id,
    session_id: sessionId,
    mode: task.mode,
    site: {
      portal_key: checked.value.portal.portal_key,
      domains: [...checked.value.portal.domains],
      login_path: null,
    },
    start_url: task.startUrl,
    goal: draft ? draft.goal : task.goal,
    field_map: draft ? draft.fieldMap : null,
    answer_keys: task.answerKeys,
    credential,
    max_steps: task.maxSteps,
  };
  const run = {
    deps,
    ctx,
    task,
    site: checked.value.site,
    portal: checked.value.portal,
    sessionId,
    credential,
    receipt,
  };
  let response: RunnerResponse | RunnerCallError;
  try {
    response = await deps.runner(request, ctx.signal);
  } catch (err) {
    response = err instanceof RunnerCallError ? err : new RunnerCallError('runner_unreachable');
  }
  return await recordRun(run, response);
}
