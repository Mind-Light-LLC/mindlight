/**
 * Resuming a parked draft (cell G4). When a person approves the draft work
 * item, a new `browser_task` job runs with `work_item_id`, reads the approved
 * (possibly edited) field map, and saves the draft. Pure builder; the live
 * insert is `enqueueBrowserResume` in store.ts.
 *
 * NOT WIRED YET: the decision handlers live in phil-ops
 * (phil-ops/lib/approvalWakeRoute.ts wraps work-item-approve for task runs).
 * Calling `buildBrowserResumeJob` there for a `phil_browser_draft` item is the
 * follow-up that makes approval resume the job without a person re-asking.
 * No `any`, no em dashes.
 */

import { isRecord } from './guards.ts';
import { BROWSER_TASK_KIND } from './types.ts';

/** The decided work item, as the decision handler returns it. */
export interface DecidedDraftItem {
  id: string;
  nonprofit_id: string;
  status: string;
  requested_by: string | null;
  draft_action: unknown;
}

/** A `phil_jobs` insert (service role, worker lane). */
export type BrowserResumeJobInsert = {
  nonprofit_id: string;
  user_id: string;
  job_type: typeof BROWSER_TASK_KIND;
  status: 'pending';
  lane: 'worker';
  payload: Record<string, unknown>;
  idempotency_key: string;
  max_attempts: number;
};

/** The resume job for an approved browser draft, or null for anything else. */
export function buildBrowserResumeJob(item: DecidedDraftItem): BrowserResumeJobInsert | null {
  if (item.status !== 'approved' || !item.requested_by) return null;
  const action = item.draft_action;
  if (!isRecord(action) || action.kind !== 'phil_browser_draft') return null;
  const { site_id: siteId, start_url: startUrl, goal } = action;
  if (typeof siteId !== 'string' || typeof startUrl !== 'string' || typeof goal !== 'string') {
    return null;
  }
  return {
    nonprofit_id: item.nonprofit_id,
    user_id: item.requested_by,
    job_type: BROWSER_TASK_KIND,
    status: 'pending',
    lane: 'worker',
    payload: { site_id: siteId, start_url: startUrl, goal, mode: 'draft', work_item_id: item.id },
    idempotency_key: `browser_resume:${item.id}`,
    // One attempt: a saved draft is never retried blind (runTask.ts).
    max_attempts: 1,
  };
}

/** Input for resuming a browser session that parked on a 2FA verification prompt. */
export interface Browser2faResumeInput {
  nonprofitId: string;
  userId: string;
  siteId: string;
  startUrl: string;
  goal: string;
  twoFactorCode: string;
  workItemId?: string | null;
  sessionId?: string | null;
  sourceJobId?: string | null;
  provider?: string | null;
  attemptKey?: string | null;
}

const TWO_FACTOR_CODE_RE = /^[A-Za-z0-9-]{4,16}$/;

/**
 * Pure builder for a 2FA handoff resume job. Single attempt (`max_attempts: 1`)
 * because verification codes are short-lived and single-use.
 */
export function buildBrowser2faResumeJob(
  input: Browser2faResumeInput,
): BrowserResumeJobInsert | null {
  const nonprofitId = input.nonprofitId.trim();
  const userId = input.userId.trim();
  const siteId = input.siteId.trim();
  const startUrl = input.startUrl.trim();
  const goal = input.goal.trim();
  const code = input.twoFactorCode.trim();
  if (!nonprofitId || !userId || !siteId || !startUrl || !goal) return null;
  if (!TWO_FACTOR_CODE_RE.test(code)) return null;

  const scope = input.workItemId?.trim() || input.sessionId?.trim() || siteId;
  const attempt = input.attemptKey?.trim() || String(Date.now());
  return {
    nonprofit_id: nonprofitId,
    user_id: userId,
    job_type: BROWSER_TASK_KIND,
    status: 'pending',
    lane: 'worker',
    payload: {
      site_id: siteId,
      start_url: startUrl,
      goal,
      mode: 'read',
      two_factor_code: code,
      ...(input.workItemId?.trim() ? { work_item_id: input.workItemId.trim() } : {}),
      ...(input.sessionId?.trim() ? { resume_session_id: input.sessionId.trim() } : {}),
      ...(input.sourceJobId?.trim() ? { source_job_id: input.sourceJobId.trim() } : {}),
      ...(input.provider?.trim() ? { provider: input.provider.trim() } : {}),
    },
    idempotency_key: `browser_2fa_resume:${scope}:${attempt}`,
    max_attempts: 1,
  };
}

/** Build a 2FA resume job directly from a parked `phil_browser_handoff` work item. */
export function buildBrowser2faResumeFromHandoff(
  item: DecidedDraftItem,
  userId: string,
  twoFactorCode: string,
  attemptKey?: string | null,
): BrowserResumeJobInsert | null {
  const action = item.draft_action;
  if (!isRecord(action) || action.kind !== 'phil_browser_handoff') return null;
  const siteId = typeof action.site_id === 'string' ? action.site_id : '';
  const startUrl =
    typeof action.url === 'string'
      ? action.url
      : typeof action.start_url === 'string'
        ? action.start_url
        : '';
  const portalKey = typeof action.portal_key === 'string' ? action.portal_key : '';
  const sessionId = typeof action.session_id === 'string' ? action.session_id : null;
  const sourceJobId = typeof action.source_job_id === 'string' ? action.source_job_id : null;
  const goal =
    typeof action.goal === 'string' && action.goal.trim()
      ? action.goal.trim()
      : `Submit verification code and complete sync on ${portalKey || 'portal'}`;
  return buildBrowser2faResumeJob({
    nonprofitId: item.nonprofit_id,
    userId,
    siteId,
    startUrl,
    goal,
    twoFactorCode,
    workItemId: item.id,
    sessionId,
    sourceJobId,
    provider: portalKey || null,
    attemptKey,
  });
}
