/**
 * Workspace Proactivity & Interruption Guard (Phase 4).
 *
 * Ensures Phil can act proactively across workspaces without interrupting
 * active human flow (typing, voice, open workbench modals, or quiet hours).
 *
 * Three attention tiers:
 * - `ambient`: quietly updates badges/inbox/cards with zero popup.
 * - `gentle_nudge`: non-blocking toast when idle; buffered while busy.
 * - `urgent_interrupt`: critical deadline, failed payment, or authenticated
 *   verification request; never steals keyboard focus and stays visual-only
 *   if voice is active.
 *
 * Pure deterministic logic only. No React, no network I/O, no `any`.
 */

export type ProactivityTier = 'ambient' | 'gentle_nudge' | 'urgent_interrupt';

export type ProactiveDeliveryMode = 'inbox_only' | 'toast' | 'banner_no_focus_steal' | 'defer';

export type DeferralReason = 'user_typing' | 'voice_active' | 'modal_open' | 'quiet_hours';

export interface ProactiveNoticeCandidate {
  readonly id: string;
  readonly tier: ProactivityTier;
  readonly title: string;
  readonly body: string;
  readonly workspaceScopeId: string;
  readonly createdAtIso: string;
  readonly linkPath?: string;
}

export interface UserActivityState {
  readonly isTyping: boolean;
  readonly isVoiceActive: boolean;
  readonly isModalOpen: boolean;
  readonly isInQuietHours: boolean;
  /** Epoch ms of last user keystroke/click; used to avoid interrupting mid-thought. */
  readonly lastInteractionAtMs: number;
}

export interface ProactiveDeliveryDecision {
  readonly mode: ProactiveDeliveryMode;
  readonly reason: DeferralReason | null;
  readonly stealFocus: false;
  readonly suppressAudio: boolean;
}

/** Minimum pause after last keystroke before releasing a gentle nudge (4 seconds). */
export const DEFAULT_IDLE_GRACE_MS = 4_000;

function firstBusyReason(
  activity: UserActivityState,
  nowMs: number,
  idleGraceMs: number,
): DeferralReason | null {
  if (activity.isVoiceActive) return 'voice_active';
  if (activity.isTyping) return 'user_typing';
  if (nowMs - activity.lastInteractionAtMs < idleGraceMs) return 'user_typing';
  if (activity.isModalOpen) return 'modal_open';
  if (activity.isInQuietHours) return 'quiet_hours';
  return null;
}

/** Decide whether a proactive notice should surface now or buffer cleanly. */
export function decideProactiveDelivery(
  notice: ProactiveNoticeCandidate,
  activity: UserActivityState,
  nowMs: number = Date.now(),
  idleGraceMs: number = DEFAULT_IDLE_GRACE_MS,
): ProactiveDeliveryDecision {
  if (notice.tier === 'ambient') {
    return {
      mode: 'inbox_only',
      reason: null,
      stealFocus: false,
      suppressAudio: true,
    };
  }

  if (notice.tier === 'urgent_interrupt') {
    return {
      mode: 'banner_no_focus_steal',
      reason: null,
      stealFocus: false,
      suppressAudio: activity.isVoiceActive || activity.isInQuietHours,
    };
  }

  const busy = firstBusyReason(activity, nowMs, idleGraceMs);
  if (busy) {
    return {
      mode: 'defer',
      reason: busy,
      stealFocus: false,
      suppressAudio: true,
    };
  }

  return {
    mode: 'toast',
    reason: null,
    stealFocus: false,
    suppressAudio: activity.isInQuietHours,
  };
}

/** Append a notice to a deferred queue without duplicates. */
export function enqueueDeferredNotice(
  queue: readonly ProactiveNoticeCandidate[],
  notice: ProactiveNoticeCandidate,
  maxItems = 25,
): ProactiveNoticeCandidate[] {
  if (queue.some((item) => item.id === notice.id)) {
    return [...queue];
  }
  const next = [...queue, notice];
  return next.length > maxItems ? next.slice(next.length - maxItems) : next;
}

/**
 * Flush any buffered notices that are now safe to surface, keeping still-blocked
 * items in the remaining queue.
 */
export function flushDeferredProactiveQueue(
  queue: readonly ProactiveNoticeCandidate[],
  activity: UserActivityState,
  nowMs: number = Date.now(),
  idleGraceMs: number = DEFAULT_IDLE_GRACE_MS,
): {
  readyToShow: ProactiveNoticeCandidate[];
  stillDeferred: ProactiveNoticeCandidate[];
} {
  const readyToShow: ProactiveNoticeCandidate[] = [];
  const stillDeferred: ProactiveNoticeCandidate[] = [];

  for (const item of queue) {
    const decision = decideProactiveDelivery(item, activity, nowMs, idleGraceMs);
    if (decision.mode === 'defer') {
      stillDeferred.push(item);
    } else {
      readyToShow.push(item);
    }
  }

  return { readyToShow, stillDeferred };
}
