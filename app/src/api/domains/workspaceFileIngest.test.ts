import { beforeEach, describe, expect, it, vi } from 'vitest';

type ChangeHandler = (payload: { new?: unknown }) => void;

const { mockOpen, mockClose, channelsByName } = vi.hoisted(() => {
  const map = new Map<
    string,
    {
      joinedOnce: boolean;
      handler: ChangeHandler | null;
      onCalls: number;
      subscribeCalls: number;
    }
  >();

  const open = vi.fn((name: string) => {
    let existing = map.get(name);
    if (!existing) {
      existing = {
        joinedOnce: false,
        handler: null,
        onCalls: 0,
        subscribeCalls: 0,
      };
      map.set(name, existing);
    }
    const state = existing;
    const channel = {
      get joinedOnce() {
        return state.joinedOnce;
      },
      on(_type: string, _filter: unknown, cb: ChangeHandler) {
        if (state.joinedOnce) {
          throw new Error(
            `cannot add \`postgres_changes\` callbacks for realtime:${name} after \`subscribe()\`.`,
          );
        }
        state.onCalls += 1;
        state.handler = cb;
        return channel;
      },
      subscribe() {
        state.joinedOnce = true;
        state.subscribeCalls += 1;
        return channel;
      },
    };
    return channel;
  });

  const close = vi.fn((_channel: unknown) => {
    map.clear();
  });

  return { mockOpen: open, mockClose: close, channelsByName: map };
});

vi.mock('@lib/realtime/realtimeChannel', () => ({
  openRealtimeChannel: mockOpen,
  closeRealtimeChannel: mockClose,
}));

vi.mock('@api/client', () => ({
  api: {
    supabase: {
      from: vi.fn(),
    },
  },
}));

import { subscribeToIngestResults, toIngestSummary } from './workspaceFileIngest';

describe('workspaceFileIngest', () => {
  beforeEach(() => {
    channelsByName.clear();
    mockOpen.mockClear();
    mockClose.mockClear();
  });

  it('multiplexes concurrent subscribers for the same nonprofit without re-binding after subscribe()', () => {
    const first = vi.fn();
    const second = vi.fn();

    const unsubFirst = subscribeToIngestResults('mind-light-test-nonprofit', first);
    expect(() => subscribeToIngestResults('mind-light-test-nonprofit', second)).not.toThrow();
    const unsubSecond = subscribeToIngestResults('mind-light-test-nonprofit', second);

    expect(mockOpen).toHaveBeenCalledTimes(1);
    const entry = channelsByName.get('file-ingest:mind-light-test-nonprofit');
    expect(entry?.onCalls).toBe(1);
    expect(entry?.subscribeCalls).toBe(1);

    entry?.handler?.({
      new: {
        workspace_file_id: 'file-1',
        status: 'complete',
        extraction_tier: 'text',
        derived: {
          title: '2026 Audit Report',
          summary: 'Clean opinion with no findings.',
          confidence: 0.92,
        },
      },
    });

    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);

    unsubFirst();
    expect(mockClose).not.toHaveBeenCalled();

    unsubSecond();
    expect(mockClose).toHaveBeenCalledTimes(1);
  });

  it('ignores pending rows in toIngestSummary', () => {
    expect(
      toIngestSummary({
        workspace_file_id: 'file-1',
        status: 'pending',
      }),
    ).toBeNull();
  });
});
