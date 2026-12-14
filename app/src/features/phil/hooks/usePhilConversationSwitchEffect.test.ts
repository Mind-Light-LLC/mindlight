import { describe, expect, it } from 'vitest';
import { shouldSkipRemountRehydration } from './usePhilConversationSwitchEffect';

describe('shouldSkipRemountRehydration', () => {
  it('skips reset on a fresh mount that points at the SAME conversation the store already hydrated', () => {
    // Fresh mount => prevConversationId is null. The store (survived the remount)
    // already reflects conversation "conv-a", so re-hydrating would clobber input/thinking.
    expect(
      shouldSkipRemountRehydration(null, 'conv-a', {
        hasHydrated: true,
        hydratedConversationId: 'conv-a',
      }),
    ).toBe(true);
  });

  it('does NOT skip a genuine conversation switch (prev id is non-null and differs)', () => {
    expect(
      shouldSkipRemountRehydration('conv-a', 'conv-b', {
        hasHydrated: true,
        hydratedConversationId: 'conv-a',
      }),
    ).toBe(false);
  });

  it('does NOT skip a fresh mount when the store reflects a DIFFERENT conversation', () => {
    // e.g. the user clicked a different sidebar chat while the Phil tab was unmounted:
    // active is conv-b but the store still holds conv-a, so it must re-hydrate.
    expect(
      shouldSkipRemountRehydration(null, 'conv-b', {
        hasHydrated: true,
        hydratedConversationId: 'conv-a',
      }),
    ).toBe(false);
  });

  it('does NOT skip the very first mount (store never hydrated)', () => {
    expect(
      shouldSkipRemountRehydration(null, 'conv-a', {
        hasHydrated: false,
        hydratedConversationId: null,
      }),
    ).toBe(false);
  });

  it('skips a remount of the new-conversation (null) state that was already greeted', () => {
    expect(
      shouldSkipRemountRehydration(null, null, {
        hasHydrated: true,
        hydratedConversationId: null,
      }),
    ).toBe(true);
  });
});
