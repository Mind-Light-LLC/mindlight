import React from 'react';
import { render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Phil's share of the realtime census: one channel, and only while a turn runs.
 *
 * Sibling of `src/lib/realtime/realtimeCensus.test.tsx`. The composite table is
 * in `docs/engineering/REALTIME_POSTURE.md`.
 *
 * The reason this file is worth having: reading the code suggests a Phil turn
 * opens THREE channels (`phil-job-<id>`, `phil-job-stream-<id>`,
 * `phil-assistant-runs-<convId>`). It opens one. The two job channels live in
 * `subscribeInvokeAndWaitForPhilJob`, which nothing in `src/` calls.
 */

const supabaseMocks = vi.hoisted(() => ({ removeChannel: vi.fn() }));

vi.mock('@lib/supabaseClient', async () => {
  const { makeFakeSupabaseModule } = await import('@lib/realtime/realtimeTestKit');
  return makeFakeSupabaseModule(supabaseMocks.removeChannel);
});

import { realtimeCensus, resetRealtimeCensus } from '@lib/realtime';
import { usePhilAssistantRunProgress } from './usePhilAssistantRunProgress';

const CONVERSATION_ID = 'conv-census';

// Stable identity, as `usePhilThinkingSetter` provides in production (a
// `useCallback` over a reducer dispatch). A fresh function here would re-open
// the channel on every render.
const SET_THINKING = () => {};

const Turn = ({ enabled }: { enabled: boolean }) => {
  usePhilAssistantRunProgress({
    conversationId: CONVERSATION_ID,
    enabled,
    setThinkingState: SET_THINKING,
  });
  return null;
};

describe('phil realtime census', () => {
  beforeEach(() => {
    resetRealtimeCensus();
    supabaseMocks.removeChannel.mockClear();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    resetRealtimeCensus();
  });

  it('opens one channel with one binding while a turn is in flight', () => {
    const view = render(<Turn enabled />);
    const census = realtimeCensus();

    expect(census.entries.map((e) => e.name)).toEqual([`phil-assistant-runs-${CONVERSATION_ID}`]);
    // One `*` binding, not an INSERT binding plus an UPDATE binding whose
    // handlers were the same function. Two bindings meant two authorization
    // checks per change to reach one call.
    expect(census.postgresChanges).toBe(1);

    view.unmount();
    expect(realtimeCensus().channels).toBe(0);
  });

  it('opens nothing when no turn is running', () => {
    const view = render(<Turn enabled={false} />);
    expect(realtimeCensus().channels).toBe(0);
    view.unmount();
  });

  it('closes the channel when the turn ends rather than holding it open', () => {
    const view = render(<Turn enabled />);
    expect(realtimeCensus().channels).toBe(1);

    // A turn ending flips `enabled`, which is the whole lifecycle: one join and
    // one leave per Phil turn, not one channel held for the session.
    view.rerender(<Turn enabled={false} />);
    expect(realtimeCensus().channels).toBe(0);

    view.unmount();
  });
});
