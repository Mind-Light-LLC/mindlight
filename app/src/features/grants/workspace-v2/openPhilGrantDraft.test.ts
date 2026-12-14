import { describe, it, expect, vi, afterEach } from 'vitest';
import { openPhilGrantDraft } from './openPhilGrantDraft';

describe('openPhilGrantDraft', () => {
  afterEach(() => vi.restoreAllMocks());

  it('dispatches a governed open-phil handoff with the grants snapshot', () => {
    const spy = vi.spyOn(window, 'dispatchEvent');
    const ok = openPhilGrantDraft({
      nonprofitName: 'Helping Hands',
      totalApplications: 3,
      openApplications: 2,
    });

    expect(ok).toBe(true);
    expect(spy).toHaveBeenCalledTimes(1);
    const event = spy.mock.calls[0][0] as CustomEvent;
    expect(event.type).toBe('open-phil');
    expect(event.detail.submitImmediately).toBe(true);
    // It asks for approval and never claims it will create the grant on its own.
    expect(String(event.detail.prompt)).toMatch(/approval/i);
    expect(String(event.detail.prompt)).toMatch(/Do not create the application on your own/i);
    expect(event.detail.sourceContext.grantsWorkspaceDraft.assistantIntent).toBe('grant_create');
    expect(event.detail.sourceContext.grantsWorkspaceDraft.snapshot.totalApplications).toBe(3);
  });

  it('returns false without a window (SSR/test) so the caller can be honest', () => {
    const original = globalThis.window;
    // @ts-expect-error force the no-window branch
    delete globalThis.window;
    try {
      expect(
        openPhilGrantDraft({ nonprofitName: null, totalApplications: 0, openApplications: 0 }),
      ).toBe(false);
    } finally {
      globalThis.window = original;
    }
  });
});
