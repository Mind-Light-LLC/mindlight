import { describe, expect, it } from 'vitest';
import {
  decideProactiveDelivery,
  enqueueDeferredNotice,
  flushDeferredProactiveQueue,
  type ProactiveNoticeCandidate,
  type UserActivityState,
} from './proactivityGuard';

const idleUser: UserActivityState = {
  isTyping: false,
  isVoiceActive: false,
  isModalOpen: false,
  isInQuietHours: false,
  lastInteractionAtMs: 1_000,
};

const gentleNotice: ProactiveNoticeCandidate = {
  id: 'n-1',
  tier: 'gentle_nudge',
  title: 'Grant report ready to review',
  body: 'Phil drafted Q3 milestones.',
  workspaceScopeId: 'np-1',
  createdAtIso: '2026-12-10T21:56:00Z',
};

describe('decideProactiveDelivery', () => {
  it('routes ambient updates quietly to inbox_only without popping up', () => {
    const decision = decideProactiveDelivery(
      { ...gentleNotice, tier: 'ambient' },
      idleUser,
      10_000,
    );
    expect(decision.mode).toBe('inbox_only');
    expect(decision.stealFocus).toBe(false);
  });

  it('defers gentle nudges while user is typing, in voice, inside a modal, or in quiet hours', () => {
    expect(
      decideProactiveDelivery(gentleNotice, { ...idleUser, isTyping: true }, 10_000),
    ).toMatchObject({ mode: 'defer', reason: 'user_typing' });

    expect(
      decideProactiveDelivery(gentleNotice, { ...idleUser, isVoiceActive: true }, 10_000),
    ).toMatchObject({ mode: 'defer', reason: 'voice_active' });

    expect(
      decideProactiveDelivery(gentleNotice, { ...idleUser, isModalOpen: true }, 10_000),
    ).toMatchObject({ mode: 'defer', reason: 'modal_open' });

    expect(
      decideProactiveDelivery(gentleNotice, { ...idleUser, isInQuietHours: true }, 10_000),
    ).toMatchObject({ mode: 'defer', reason: 'quiet_hours' });
  });

  it('surfaces gentle nudges as a non-focus-stealing toast once user is idle past grace period', () => {
    const tooSoon = decideProactiveDelivery(gentleNotice, idleUser, 2_500);
    expect(tooSoon.mode).toBe('defer');

    const ready = decideProactiveDelivery(gentleNotice, idleUser, 10_000);
    expect(ready.mode).toBe('toast');
    expect(ready.stealFocus).toBe(false);
  });

  it('surfaces urgent_interrupt without stealing focus and suppresses audio during voice', () => {
    const decision = decideProactiveDelivery(
      { ...gentleNotice, tier: 'urgent_interrupt' },
      { ...idleUser, isVoiceActive: true },
      10_000,
    );
    expect(decision.mode).toBe('banner_no_focus_steal');
    expect(decision.stealFocus).toBe(false);
    expect(decision.suppressAudio).toBe(true);
  });
});

describe('deferred proactive queue', () => {
  it('deduplicates queued notices and flushes them when user becomes idle', () => {
    let queue = enqueueDeferredNotice([], gentleNotice);
    queue = enqueueDeferredNotice(queue, gentleNotice);
    expect(queue).toHaveLength(1);

    const stillBusy = flushDeferredProactiveQueue(queue, { ...idleUser, isTyping: true }, 10_000);
    expect(stillBusy.readyToShow).toHaveLength(0);
    expect(stillBusy.stillDeferred).toHaveLength(1);

    const flushed = flushDeferredProactiveQueue(queue, idleUser, 10_000);
    expect(flushed.readyToShow).toHaveLength(1);
    expect(flushed.stillDeferred).toHaveLength(0);
  });
});
