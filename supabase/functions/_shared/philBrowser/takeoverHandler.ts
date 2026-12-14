/**
 * Takeover and Live View action orchestration for `phil-browser-session` (Cell 2).
 *
 * Enforces JWT auth, nonprofit membership, personal_owner isolation, 15-minute
 * idle auto-hibernate, automatic blindfolded pause on human_control, and page
 * re-read on handback. Dependency-injected for deterministic Deno unit tests.
 *
 * Zero `any`, zero em dashes.
 */

import {
  applyIdleHibernate,
  canUserAccessSession,
  DEFAULT_LIVE_VIEW_BASE_URL,
  IDLE_HIBERNATE_MS,
  type LiveBrowserSessionRecord,
  type LiveBrowserSessionView,
  signLiveViewUrl,
  type TakeoverErrorCode,
  toLiveBrowserSessionView,
  transitionBeginHandback,
  transitionCompleteHandback,
  transitionTakeControl,
} from './liveSession.ts';

export type TakeoverAction = 'get_session' | 'take_control' | 'done' | 'heartbeat';

export type TakeoverResult =
  | {
      ok: true;
      session: LiveBrowserSessionView;
      reread_url?: string | null;
    }
  | {
      ok: false;
      error: TakeoverErrorCode;
      status: number;
    };

export interface TakeoverDeps {
  getUserId: (req: Request) => Promise<string | null>;
  canAccessNonprofit: (userId: string, nonprofitId: string) => Promise<boolean>;
  loadSession: (nonprofitId: string, sessionId: string) => Promise<LiveBrowserSessionRecord | null>;
  saveSession: (record: LiveBrowserSessionRecord) => Promise<void>;
  notifyRecordingPause?: (sessionId: string, paused: boolean, reason: string) => Promise<void>;
  rereadPageUrl?: (
    record: LiveBrowserSessionRecord,
  ) => Promise<{ ok: true; url: string } | { ok: false; error: TakeoverErrorCode }>;
  readEnv: (name: string) => string | undefined;
  now?: () => number;
}

const ERROR_HTTP_STATUS: Record<TakeoverErrorCode, number> = {
  unauthorized: 401,
  forbidden_nonprofit: 403,
  personal_session_owner_only: 403,
  not_control_holder: 403,
  session_not_found: 404,
  session_hibernated: 409,
  session_closed: 409,
  control_already_held: 409,
  invalid_state_transition: 409,
  handback_url_not_allowed: 422,
  invalid_request: 400,
};

function fail(error: TakeoverErrorCode): TakeoverResult {
  return { ok: false, error, status: ERROR_HTTP_STATUS[error] };
}

function readId(body: Record<string, unknown>, key: string): string {
  const val = body[key];
  if (typeof val !== 'string') return '';
  const trimmed = val.trim();
  return trimmed.length > 0 && trimmed.length <= 128 ? trimmed : '';
}

async function mintForSession(
  record: LiveBrowserSessionRecord,
  actorUserId: string,
  deps: TakeoverDeps,
  nowMs: number,
) {
  if (record.lifecycle !== 'active') return null;
  const secret = deps.readEnv('PHIL_BROWSER_RUNNER_SECRET') ?? '';
  if (!secret.trim()) return null;
  const baseUrl =
    deps.readEnv('PHIL_AGENTCORE_LIVE_VIEW_BASE_URL')?.trim() || DEFAULT_LIVE_VIEW_BASE_URL;
  return await signLiveViewUrl({
    baseUrl,
    sessionId: record.session_id,
    nonprofitId: record.nonprofit_id,
    actorUserId,
    portalDomain: record.portal_domain,
    secret,
    nowMs,
  });
}

export async function runTakeoverAction(
  action: TakeoverAction,
  body: Record<string, unknown>,
  req: Request,
  deps: TakeoverDeps,
): Promise<TakeoverResult> {
  const userId = await deps.getUserId(req);
  if (!userId) return fail('unauthorized');

  const nonprofitId = readId(body, 'nonprofit_id');
  const sessionId = readId(body, 'session_id');
  if (!nonprofitId || !sessionId) return fail('invalid_request');

  const allowedOrg = await deps.canAccessNonprofit(userId, nonprofitId);
  if (!allowedOrg) return fail('forbidden_nonprofit');

  const rawSession = await deps.loadSession(nonprofitId, sessionId);
  if (!rawSession || rawSession.nonprofit_id !== nonprofitId) {
    return fail('session_not_found');
  }

  const nowMs = deps.now ? deps.now() : Date.now();
  const { record: session, hibernatedNow } = applyIdleHibernate(rawSession, nowMs);
  if (hibernatedNow) {
    await deps.notifyRecordingPause?.(session.session_id, true, 'idle_hibernate');
    await deps.saveSession(session);
  }

  const access = canUserAccessSession(session, userId);
  if (!access.ok) return fail(access.error);

  if (action === 'get_session') {
    const liveView = await mintForSession(session, userId, deps, nowMs);
    return { ok: true, session: toLiveBrowserSessionView(session, userId, liveView) };
  }

  if (action === 'heartbeat') {
    if (session.lifecycle === 'hibernated') return fail('session_hibernated');
    if (session.lifecycle === 'closed') return fail('session_closed');
    const nowIso = new Date(nowMs).toISOString();
    const touched: LiveBrowserSessionRecord = {
      ...session,
      last_activity_at: nowIso,
      hibernate_at: new Date(nowMs + IDLE_HIBERNATE_MS).toISOString(),
      updated_at: nowIso,
    };
    await deps.saveSession(touched);
    const liveView = await mintForSession(touched, userId, deps, nowMs);
    return { ok: true, session: toLiveBrowserSessionView(touched, userId, liveView) };
  }

  if (action === 'take_control') {
    const next = transitionTakeControl(session, userId, nowMs);
    if (!next.ok) return fail(next.error);
    await deps.notifyRecordingPause?.(next.value.session_id, true, 'human_control');
    await deps.saveSession(next.value);
    const liveView = await mintForSession(next.value, userId, deps, nowMs);
    return { ok: true, session: toLiveBrowserSessionView(next.value, userId, liveView) };
  }

  if (action === 'done') {
    const handing = transitionBeginHandback(session, userId, nowMs);
    if (!handing.ok) return fail(handing.error);
    await deps.saveSession(handing.value);

    const reread = deps.rereadPageUrl
      ? await deps.rereadPageUrl(handing.value)
      : { ok: true as const, url: handing.value.current_url };
    if (!reread.ok) return fail(reread.error);

    const resumed = transitionCompleteHandback(handing.value, reread.url, nowMs);
    if (!resumed.ok) return fail(resumed.error);

    await deps.notifyRecordingPause?.(resumed.value.session_id, false, 'agent_driving');
    await deps.saveSession(resumed.value);
    const liveView = await mintForSession(resumed.value, userId, deps, nowMs);
    return {
      ok: true,
      session: toLiveBrowserSessionView(resumed.value, userId, liveView),
      reread_url: resumed.value.current_url,
    };
  }

  return fail('invalid_request');
}
