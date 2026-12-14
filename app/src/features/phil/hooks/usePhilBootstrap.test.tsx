import { StrictMode, type ReactNode, type SetStateAction } from 'react';
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PhilMessage } from '../types';
import { usePhilBootstrap, type UsePhilBootstrapParams } from './usePhilBootstrap';

type RuntimeResponse = { data: Record<string, unknown> | null };

const { getAssistantRuntime } = vi.hoisted(() => ({
  getAssistantRuntime: vi.fn<(params: Record<string, unknown>) => Promise<RuntimeResponse>>(),
}));

vi.mock('@api', () => ({
  intelligenceApi: { getAssistantRuntime },
}));

const deferred = <T,>() => {
  let resolve: (value: T) => void = () => {};
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
};

/** The message store every Phil surface shares; survives PhilView remounts. */
const createSharedMessageStore = (initial: PhilMessage[] = []) => {
  const store = { messages: initial };
  const setMessages = (update: SetStateAction<PhilMessage[]>) => {
    store.messages = typeof update === 'function' ? update(store.messages) : update;
  };
  return { store, setMessages };
};

const buildParams = (
  setMessages: UsePhilBootstrapParams['setMessages'],
  activeConversationId: string | null,
): UsePhilBootstrapParams => ({
  nonprofitId: 'np-1',
  hasLoadedHistoryRef: { current: false },
  pendingPhilHandoffRef: { current: null },
  setInput: vi.fn(),
  setLastDomain: vi.fn(),
  setConversations: vi.fn(),
  setActiveConversationId: vi.fn(),
  setMessages,
  setAssistantRuntime: vi.fn(),
  setPhilBootstrapComplete: vi.fn(),
  setSkipPhilTabDraftRestore: vi.fn(),
  loadAllConversations: vi.fn(async () => []),
  normalizeLoadedConversations: vi.fn(async (rows) => rows),
  activeConversationIdRef: { current: activeConversationId },
});

const flush = () => act(async () => {});

const pickedThread: PhilMessage[] = [
  { role: 'user', content: 'How are grants tracking?' },
  { role: 'assistant', content: 'Two reports are due this month.' },
];

describe('usePhilBootstrap', () => {
  beforeEach(() => {
    getAssistantRuntime.mockReset();
    sessionStorage.clear();
  });

  it('ignores a runtime response that lands after PhilView unmounted, keeping the picked thread', async () => {
    const { store, setMessages } = createSharedMessageStore();
    const staleRuntime = deferred<RuntimeResponse>();
    getAssistantRuntime.mockReturnValueOnce(staleRuntime.promise);

    // Capsule click mounts PhilView; the bootstrap awaits the runtime call.
    const first = buildParams(setMessages, null);
    const firstMount = renderHook((props: UsePhilBootstrapParams) => usePhilBootstrap(props), {
      initialProps: first,
    });
    await flush();
    expect(getAssistantRuntime).toHaveBeenCalledTimes(1);

    // "All conversations" unmounts PhilView while that call is still in flight.
    firstMount.unmount();

    // Picking a conversation remounts PhilView and the switch effect hydrates the thread.
    getAssistantRuntime.mockResolvedValueOnce({ data: { memberContext: null } });
    const second = buildParams(setMessages, 'conv-picked');
    renderHook((props: UsePhilBootstrapParams) => usePhilBootstrap(props), {
      initialProps: second,
    });
    setMessages(pickedThread);
    await flush();
    expect(store.messages).toEqual(pickedThread);

    // The first mount's runtime response finally lands.
    await act(async () => {
      staleRuntime.resolve({ data: { memberContext: null } });
    });

    expect(store.messages).toEqual(pickedThread);
    expect(first.setAssistantRuntime).not.toHaveBeenCalled();
    expect(first.setConversations).not.toHaveBeenCalled();
    expect(first.setActiveConversationId).not.toHaveBeenCalled();
  });

  it('leaves a thread picked during the same mount alone, including a pending handoff', async () => {
    const { store, setMessages } = createSharedMessageStore();
    const runtime = deferred<RuntimeResponse>();
    getAssistantRuntime.mockReturnValueOnce(runtime.promise);
    sessionStorage.setItem(
      'mindlight_phil_handoff',
      JSON.stringify({ conversationId: 'conv-from-handoff' }),
    );

    const params = buildParams(setMessages, null);
    renderHook((props: UsePhilBootstrapParams) => usePhilBootstrap(props), {
      initialProps: params,
    });
    await flush();

    // The user picks a thread from the sidebar before the runtime call returns.
    params.activeConversationIdRef.current = 'conv-picked';
    setMessages(pickedThread);

    await act(async () => {
      runtime.resolve({ data: { memberContext: null } });
    });

    expect(store.messages).toEqual(pickedThread);
    expect(params.setActiveConversationId).not.toHaveBeenCalled();
    expect(params.setPhilBootstrapComplete).toHaveBeenCalledWith(true);
    expect(sessionStorage.getItem('mindlight_phil_handoff')).toBeNull();
  });

  it('still completes the bootstrap under StrictMode double effects', async () => {
    const { store, setMessages } = createSharedMessageStore([
      { role: 'assistant', content: 'stale' },
    ]);
    getAssistantRuntime.mockResolvedValue({ data: { memberContext: null } });

    const params = buildParams(setMessages, null);
    renderHook((props: UsePhilBootstrapParams) => usePhilBootstrap(props), {
      initialProps: params,
      wrapper: ({ children }: { children: ReactNode }) => <StrictMode>{children}</StrictMode>,
    });
    await flush();

    expect(getAssistantRuntime).toHaveBeenCalledTimes(1);
    expect(params.setAssistantRuntime).toHaveBeenCalledWith({ memberContext: null });
    expect(store.messages).toEqual([]);
    expect(params.setPhilBootstrapComplete).toHaveBeenCalledWith(true);
  });
});
