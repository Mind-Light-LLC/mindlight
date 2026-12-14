/**
 * AgentCore Browser Live View session contract, strict 3-state ownership lock,
 * automatic blindfolded pause, personal_owner isolation, and 15-minute idle
 * auto-hibernate (Cell 2).
 *
 * Pure Deno TypeScript, no I/O. Zero `any`, zero em dashes.
 */

import { isOnPortalDomains } from './guards.ts';
import {
  AGENTCORE_NETWORK_MODE,
  AGENTCORE_REGION,
  type BrowserLoginScope,
  buildEncryptedProfileRef,
  DEFAULT_LIVE_VIEW_BASE_URL,
  type EncryptedBrowserProfileRef,
  IDLE_HIBERNATE_MS,
  LIVE_VIEW_URL_TTL_SECONDS,
  normalizePortalDomain,
  type SignedLiveViewUrl,
  signLiveViewUrl,
  verifyLiveViewUrl,
} from './liveViewSigning.ts';

export {
  AGENTCORE_NETWORK_MODE,
  AGENTCORE_REGION,
  type BrowserLoginScope,
  buildEncryptedProfileRef,
  DEFAULT_LIVE_VIEW_BASE_URL,
  type EncryptedBrowserProfileRef,
  IDLE_HIBERNATE_MS,
  LIVE_VIEW_URL_TTL_SECONDS,
  normalizePortalDomain,
  type SignedLiveViewUrl,
  signLiveViewUrl,
  verifyLiveViewUrl,
};

export type BrowserControlState = 'agent_driving' | 'human_control' | 'handing_back';
export type BrowserSessionLifecycle = 'active' | 'hibernated' | 'closed';

export type TakeoverErrorCode =
  | 'unauthorized'
  | 'forbidden_nonprofit'
  | 'personal_session_owner_only'
  | 'session_not_found'
  | 'session_hibernated'
  | 'session_closed'
  | 'control_already_held'
  | 'not_control_holder'
  | 'invalid_state_transition'
  | 'handback_url_not_allowed'
  | 'invalid_request';

/** Internal persisted session record. Never sent directly to the browser UI. */
export interface LiveBrowserSessionRecord {
  session_id: string;
  job_id: string;
  nonprofit_id: string;
  portal_domain: string;
  allowed_domains: string[];
  current_url: string;
  control_state: BrowserControlState;
  lifecycle: BrowserSessionLifecycle;
  login_scope: BrowserLoginScope;
  owner_user_id: string | null;
  controlled_by_user_id: string | null;
  profile_ref: string;
  region: typeof AGENTCORE_REGION;
  network_mode: typeof AGENTCORE_NETWORK_MODE;
  vision_frames_paused: boolean;
  recording_paused: boolean;
  agent_actions_paused: boolean;
  last_activity_at: string;
  hibernate_at: string;
  updated_at: string;
}

/**
 * UI-safe projection returned by `phil-browser-session`.
 * Intentionally omits internal telemetry/jargon and raw credentials.
 */
export interface LiveBrowserSessionView {
  session_id: string;
  job_id: string;
  nonprofit_id: string;
  portal_domain: string;
  current_url: string;
  control_state: BrowserControlState;
  lifecycle: BrowserSessionLifecycle;
  login_scope: BrowserLoginScope;
  live_view_url: string | null;
  live_view_expires_at: string | null;
  can_take_control: boolean;
  can_release_control: boolean;
  updated_at: string;
}

export type TransitionResult<T> = { ok: true; value: T } | { ok: false; error: TakeoverErrorCode };

/** Evaluates 15-minute idle auto-hibernate. Pure; returns updated copy if hibernated. */
export function applyIdleHibernate(
  record: LiveBrowserSessionRecord,
  nowMs: number,
): { record: LiveBrowserSessionRecord; hibernatedNow: boolean } {
  if (record.lifecycle !== 'active') return { record, hibernatedNow: false };
  const lastMs = Date.parse(record.last_activity_at);
  if (!Number.isFinite(lastMs) || nowMs - lastMs < IDLE_HIBERNATE_MS) {
    return { record, hibernatedNow: false };
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    hibernatedNow: true,
    record: {
      ...record,
      lifecycle: 'hibernated',
      controlled_by_user_id: null,
      vision_frames_paused: true,
      recording_paused: true,
      agent_actions_paused: true,
      updated_at: nowIso,
    },
  };
}

/** Enforces personal_owner isolation for federal/AOR sessions. */
export function canUserAccessSession(
  record: LiveBrowserSessionRecord,
  userId: string,
): TransitionResult<true> {
  const actor = userId.trim();
  if (!actor) return { ok: false, error: 'unauthorized' };
  if (record.login_scope === 'personal_owner' && record.owner_user_id !== actor) {
    return { ok: false, error: 'personal_session_owner_only' };
  }
  return { ok: true, value: true };
}

/** Strict 3-state lock: agent_driving -> human_control with automatic blindfolded pause. */
export function transitionTakeControl(
  record: LiveBrowserSessionRecord,
  actorUserId: string,
  nowMs: number,
): TransitionResult<LiveBrowserSessionRecord> {
  const { record: checked } = applyIdleHibernate(record, nowMs);
  if (checked.lifecycle === 'hibernated') return { ok: false, error: 'session_hibernated' };
  if (checked.lifecycle === 'closed') return { ok: false, error: 'session_closed' };
  const access = canUserAccessSession(checked, actorUserId);
  if (!access.ok) return access;
  if (checked.control_state !== 'agent_driving') {
    return { ok: false, error: 'control_already_held' };
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ok: true,
    value: {
      ...checked,
      control_state: 'human_control',
      controlled_by_user_id: actorUserId.trim(),
      vision_frames_paused: true,
      recording_paused: true,
      agent_actions_paused: true,
      last_activity_at: nowIso,
      hibernate_at: new Date(nowMs + IDLE_HIBERNATE_MS).toISOString(),
      updated_at: nowIso,
    },
  };
}

/** Strict 3-state lock: human_control -> handing_back (keeps blindfolded pause active). */
export function transitionBeginHandback(
  record: LiveBrowserSessionRecord,
  actorUserId: string,
  nowMs: number,
): TransitionResult<LiveBrowserSessionRecord> {
  const { record: checked } = applyIdleHibernate(record, nowMs);
  if (checked.lifecycle === 'hibernated') return { ok: false, error: 'session_hibernated' };
  if (checked.lifecycle === 'closed') return { ok: false, error: 'session_closed' };
  const access = canUserAccessSession(checked, actorUserId);
  if (!access.ok) return access;
  if (checked.control_state !== 'human_control') {
    return { ok: false, error: 'invalid_state_transition' };
  }
  if (checked.controlled_by_user_id !== actorUserId.trim()) {
    return { ok: false, error: 'not_control_holder' };
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ok: true,
    value: {
      ...checked,
      control_state: 'handing_back',
      vision_frames_paused: true,
      recording_paused: true,
      agent_actions_paused: true,
      last_activity_at: nowIso,
      hibernate_at: new Date(nowMs + IDLE_HIBERNATE_MS).toISOString(),
      updated_at: nowIso,
    },
  };
}

/**
 * Strict 3-state lock: handing_back -> agent_driving after page re-read verifies
 * the landed URL is still on the portal allowlist. Automatically resumes vision + recording.
 */
export function transitionCompleteHandback(
  record: LiveBrowserSessionRecord,
  rereadUrl: string,
  nowMs: number,
): TransitionResult<LiveBrowserSessionRecord> {
  const { record: checked } = applyIdleHibernate(record, nowMs);
  if (checked.lifecycle === 'hibernated') return { ok: false, error: 'session_hibernated' };
  if (checked.lifecycle === 'closed') return { ok: false, error: 'session_closed' };
  if (checked.control_state !== 'handing_back') {
    return { ok: false, error: 'invalid_state_transition' };
  }
  if (!isOnPortalDomains(rereadUrl, checked.allowed_domains)) {
    return { ok: false, error: 'handback_url_not_allowed' };
  }
  const nowIso = new Date(nowMs).toISOString();
  return {
    ok: true,
    value: {
      ...checked,
      current_url: rereadUrl,
      control_state: 'agent_driving',
      controlled_by_user_id: null,
      vision_frames_paused: false,
      recording_paused: false,
      agent_actions_paused: false,
      last_activity_at: nowIso,
      hibernate_at: new Date(nowMs + IDLE_HIBERNATE_MS).toISOString(),
      updated_at: nowIso,
    },
  };
}

/** Projects an internal session record to the minimal, jargon-free UI view. */
export function toLiveBrowserSessionView(
  record: LiveBrowserSessionRecord,
  actorUserId: string,
  liveView: SignedLiveViewUrl | null,
): LiveBrowserSessionView {
  const actor = actorUserId.trim();
  const permitted = canUserAccessSession(record, actor).ok;
  const active = record.lifecycle === 'active';
  return {
    session_id: record.session_id,
    job_id: record.job_id,
    nonprofit_id: record.nonprofit_id,
    portal_domain: record.portal_domain,
    current_url: record.current_url,
    control_state: record.control_state,
    lifecycle: record.lifecycle,
    login_scope: record.login_scope,
    live_view_url: active && permitted && liveView ? liveView.url : null,
    live_view_expires_at: active && permitted && liveView ? liveView.expires_at : null,
    can_take_control: active && permitted && record.control_state === 'agent_driving',
    can_release_control:
      active &&
      permitted &&
      record.control_state === 'human_control' &&
      record.controlled_by_user_id === actor,
    updated_at: record.updated_at,
  };
}
