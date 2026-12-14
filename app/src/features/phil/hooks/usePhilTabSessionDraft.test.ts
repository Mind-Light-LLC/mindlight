import { act, renderHook } from '@testing-library/react';
import type { Dispatch, SetStateAction } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  PHIL_SERVER_PERSIST_DEBOUNCE_MS,
  usePhilTabSessionDraft,
  type UsePhilTabSessionDraftParams,
} from './usePhilTabSessionDraft';

vi.mock('@hooks/useTabSessionDraftPersistence', () => ({
  useTabSessionDraftPersistence: vi.fn(),
}));

vi.mock('@lib/tabSessionDraftStorage', () => ({
  clearTabSessionDraft: vi.fn(),
  readTabSessionDraft: vi.fn(() => null),
  readTabSessionDraftSavedAt: vi.fn(() => null),
}));

const stateSetter = <T>() => vi.fn() as unknown as Dispatch<SetStateAction<T>>;

function buildParams(
  persistMessages: UsePhilTabSessionDraftParams['persistMessages'],
): UsePhilTabSessionDraftParams {
  return {
    nonprofitId: 'org-1',
    userId: 'user-1',
    philBootstrapComplete: true,
    skipTabDraftRestore: false,
    messages: [{ id: 'message-1', role: 'user', content: 'hello' }],
    setMessages: stateSetter<unknown[]>(),
    input: '',
    setInput: stateSetter<string>(),
    activeConversationId: 'conversation-1',
    setActiveConversationId: stateSetter<string | null>(),
    lastDomain: 'grants',
    setLastDomain: stateSetter<string | null>(),
    conversations: [
      {
        id: 'conversation-1',
        title: 'Grant review',
        modeKey: 'grants',
        workspaceLabel: 'Application',
      },
    ],
    setConversations: stateSetter<unknown[]>(),
    persistMessages,
    sendInFlightRef: { current: false },
    skipNextConversationSwitchHydrationRef: { current: false },
  };
}

describe('usePhilTabSessionDraft server persistence', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.useRealTimers();
  });

  it('persists a user conversation only after the debounce window', () => {
    const persistMessages = vi.fn<UsePhilTabSessionDraftParams['persistMessages']>(async () => ({
      error: null,
    }));

    renderHook(() => usePhilTabSessionDraft(buildParams(persistMessages)));

    act(() => vi.advanceTimersByTime(PHIL_SERVER_PERSIST_DEBOUNCE_MS - 1));
    expect(persistMessages).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(persistMessages).toHaveBeenCalledWith(
      [{ id: 'message-1', role: 'user', content: 'hello' }],
      'conversation-1',
      'Grant review',
      { modeKey: 'grants', workspaceLabel: 'Application' },
    );
  });

  it('cancels pending persistence when the hook unmounts', () => {
    const persistMessages = vi.fn<UsePhilTabSessionDraftParams['persistMessages']>(async () => ({
      error: null,
    }));
    const { unmount } = renderHook(() => usePhilTabSessionDraft(buildParams(persistMessages)));

    unmount();
    act(() => vi.advanceTimersByTime(PHIL_SERVER_PERSIST_DEBOUNCE_MS));

    expect(persistMessages).not.toHaveBeenCalled();
  });
});
