import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Team chat's share of the realtime census: three of the five channels an
 * authenticated workspace session holds.
 *
 * Sibling of `src/lib/realtime/realtimeCensus.test.tsx`, which owns the bus and
 * the map. The composite table is in `docs/engineering/REALTIME_POSTURE.md`.
 */

const supabaseMocks = vi.hoisted(() => ({ removeChannel: vi.fn() }));

vi.mock('@lib/supabaseClient', async () => {
  const { makeFakeSupabaseModule } = await import('@lib/realtime/realtimeTestKit');
  return makeFakeSupabaseModule(supabaseMocks.removeChannel);
});

vi.mock('@lib/chatCrypto', () => ({ decryptMessage: async (v: string) => v }));

import { realtimeCensus, resetRealtimeCensus } from '@lib/realtime';
import useTeamChatPresence from './useTeamChatPresence';
import { useTeamChatSubscriptions } from './useTeamChatSubscriptions';

const NONPROFIT_ID = 'np-census';
const USER_ID = 'user-census';

// Hoisted so every render passes the SAME identities, which is what production
// does: `useTeamChat` holds these as `useRef`, `useState` setters, and a
// `useCallback`. This is load-bearing, not tidiness. Fresh literals here make
// the hooks tear down and re-open their channels on every re-render, and the
// first draft of this harness did exactly that and reported 8 opens for 5
// channels. That number was the harness measuring itself.
const REFS = {
  activeChannelRef: { current: 'chan-1' as string | null },
  userProfilesRef: { current: {} as Record<string, { full_name?: string }> },
};
const SETTERS = {
  setMessages: () => {},
  setUserProfiles: () => {},
  setUnreadCounts: () => {},
  markAsRead: async () => {},
};

function TeamChatSession() {
  useTeamChatPresence({
    nonprofitId: NONPROFIT_ID,
    userId: USER_ID,
    userName: 'Census',
    activeChannelId: 'chan-1',
  });
  useTeamChatSubscriptions(NONPROFIT_ID, USER_ID, REFS, SETTERS);
  return null;
}

describe('team chat realtime census', () => {
  beforeEach(() => {
    resetRealtimeCensus();
    supabaseMocks.removeChannel.mockClear();
  });

  afterEach(() => {
    resetRealtimeCensus();
  });

  it('opens three channels: messages, presence, and the shared notification bus', () => {
    const view = render(<TeamChatSession />);
    const census = realtimeCensus();

    expect(census.entries.map((e) => e.name)).toEqual([
      `chat-notifs-shared-${USER_ID}`,
      `team-chat-${NONPROFIT_ID}`,
      `team-presence:${NONPROFIT_ID}`,
    ]);

    const byName = Object.fromEntries(census.entries.map((e) => [e.name, e]));

    // INSERT + UPDATE + DELETE on team_messages, filtered to the org.
    expect(byName[`team-chat-${NONPROFIT_ID}`].postgresChanges).toBe(3);
    // Shared across the nav badge and the open chat: one channel per user, not
    // one per consumer. Ref-counted in teamChatNotificationsBus.
    expect(byName[`chat-notifs-shared-${USER_ID}`].postgresChanges).toBe(1);

    // Presence carries no postgres_changes at all. It is presence + two
    // broadcast events (typing, read), which are not authorized per subscriber
    // and so do not scale the way the bus does.
    expect(byName[`team-presence:${NONPROFIT_ID}`].postgresChanges).toBe(0);
    expect(byName[`team-presence:${NONPROFIT_ID}`].presence).toBe(1);
    expect(byName[`team-presence:${NONPROFIT_ID}`].broadcast).toBe(2);

    // THE CEILING for this feature.
    expect(census.channels).toBeLessThanOrEqual(3);
    expect(census.postgresChanges).toBeLessThanOrEqual(4);

    view.unmount();
  });

  it('leaves nothing open after unmount', () => {
    const view = render(<TeamChatSession />);
    expect(realtimeCensus().channels).toBe(3);

    view.unmount();

    expect(realtimeCensus().channels).toBe(0);
    expect(supabaseMocks.removeChannel).toHaveBeenCalledTimes(3);
  });

  it('shares one notification channel between two consumers', () => {
    const Second = () => {
      useTeamChatSubscriptions(NONPROFIT_ID, USER_ID, REFS, SETTERS);
      return null;
    };
    const view = render(
      <>
        <TeamChatSession />
        <Second />
      </>,
    );

    // Two team-chat channels (one per consumer, each org-scoped) but only ONE
    // chat-notifs channel, because the bus ref-counts listeners.
    const names = realtimeCensus().entries.map((e) => e.name);
    expect(names.filter((n) => n === `chat-notifs-shared-${USER_ID}`)).toHaveLength(1);

    view.unmount();
    expect(realtimeCensus().channels).toBe(0);
  });
});
