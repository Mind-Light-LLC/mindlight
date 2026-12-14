/**
 * Types and plain-language helpers for the inline Phil Live Browser frame in chat.
 * Mirrors the `phil-browser-session` edge contract without exposing internal jargon in UI copy.
 */

export type BrowserControlState = 'agent_driving' | 'human_control' | 'handing_back';

export type BrowserLoginScope = 'org_shared' | 'personal_owner';

export type BrowserSessionLifecycle = 'active' | 'hibernated' | 'closed';

export type BrowserSessionAction = 'get_session' | 'take_control' | 'done' | 'heartbeat';

export type BrowserSessionErrorCode =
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

export interface BrowserSessionActionRequest {
  action: BrowserSessionAction;
  nonprofit_id: string;
  session_id: string;
}

export type BrowserSessionActionResponse =
  | {
      ok: true;
      session: LiveBrowserSessionView;
      reread_url?: string | null;
    }
  | {
      ok: false;
      error: BrowserSessionErrorCode | string;
    };

export type BrowserSessionActionHandler = (
  request: BrowserSessionActionRequest,
) => Promise<BrowserSessionActionResponse>;

export type PhilBrowserDeliverableKind =
  'save_to_grants' | 'open_loi_draft' | 'open_document' | 'open_workspace' | 'custom';

export interface PhilBrowserDeliverableAction {
  id: string;
  label: string;
  kind: PhilBrowserDeliverableKind;
  completedLabel?: string;
  href?: string | null;
  payload?: Record<string, unknown>;
}

/**
 * Strip protocol and trailing slash so the top bar shows a compact path
 * like `accounts.submittable.com/u/login`.
 */
export function formatDisplayUrl(
  rawUrl: string | null | undefined,
  fallbackDomain: string,
): string {
  const candidate = (rawUrl ?? '').trim();
  if (!candidate) return fallbackDomain.trim();
  try {
    const parsed = new URL(candidate);
    const pathname = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '');
    return `${parsed.host}${pathname}`;
  } catch {
    return candidate.replace(/^https?:\/\//i, '').replace(/\/+$/, '') || fallbackDomain.trim();
  }
}

/**
 * Map backend error codes to concise, plain-language copy with zero internal jargon.
 */
export function formatBrowserSessionError(code: string | null | undefined): string {
  switch (code) {
    case 'personal_session_owner_only':
      return 'Only the person who started this sign-in can take control.';
    case 'control_already_held':
      return 'Someone else is currently driving this page.';
    case 'not_control_holder':
      return 'Control was already handed back.';
    case 'session_hibernated':
    case 'session_closed':
      return 'This browser session has ended.';
    case 'handback_url_not_allowed':
      return 'Return to the portal page before clicking Done.';
    case 'unauthorized':
    case 'forbidden_nonprofit':
      return 'You do not have access to this browser session.';
    case 'session_not_found':
      return 'This browser session is no longer available.';
    default:
      return 'Could not update the live view. Try again.';
  }
}
