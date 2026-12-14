import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { intelligenceApi } from '@api';
import type { PhilThinkingState } from '../types';
import type { PhilHydrationTracker } from '../contexts/PhilStateContext';

/**
 * Decides whether a fresh MOUNT should skip the ephemeral reset + re-hydration.
 *
 * `prevConversationId === null` uniquely identifies a fresh mount (a genuine in-mount
 * switch always carries the previous non-null id). On such a mount, if the shared chat
 * store has already hydrated this exact conversation on a PRIOR mount, re-running the
 * reset would needlessly clobber the user's typed input, in-flight thinking, and
 * streaming index. A genuine conversation switch (id actually changed) never reaches
 * this because its `prevConversationId` is non-null.
 *
 * Pure and exported so the decision can be unit-tested in isolation.
 */
export function shouldSkipRemountRehydration(
  prevConversationId: string | null,
  activeConversationId: string | null,
  hydration: PhilHydrationTracker,
): boolean {
  if (prevConversationId !== null) return false;
  return hydration.hasHydrated && hydration.hydratedConversationId === activeConversationId;
}

type UsePhilConversationSwitchEffectParams = {
  activeConversationId: string | null;
  nonprofit: { id?: string } | null | undefined;
  hasLoadedHistoryRef: MutableRefObject<boolean>;
  prevConversationIdRef: MutableRefObject<string | null>;
  hydrationRef: MutableRefObject<PhilHydrationTracker>;
  skipNextConversationSwitchHydrationRef: MutableRefObject<boolean>;
  sendInFlightRef: MutableRefObject<boolean>;
  setInput: Dispatch<SetStateAction<string>>;
  setAttachment: Dispatch<SetStateAction<unknown>>;
  setThinkingState: Dispatch<SetStateAction<PhilThinkingState>>;
  setStreamingIdx: Dispatch<SetStateAction<number>>;
  setIsTyping: Dispatch<SetStateAction<boolean>>;
  clearQueue: () => void;
  loadConversation: (id: string) => Promise<unknown[]>;
  resetPersistedId: () => void;
  setMessages: Dispatch<SetStateAction<unknown[]>>;
  setAssistantRuntime: Dispatch<SetStateAction<unknown>>;
  assistantRuntime: unknown;
  buildWelcomeMessage: (
    mode?: 'daily' | 'reentry',
    runtimeOverride?: unknown,
  ) => { content: string; variantKey?: string };
  persistGreetingUsage: (variantKey: string, runtimeOverride?: unknown) => Promise<void>;
};

/**
 * Runs only when `activeConversationId` changes — not when assistant runtime refreshes.
 * Prevents re-hydrating the same thread (duplicate greetings / persistence that felt like a resend).
 */
export function usePhilConversationSwitchEffect({
  activeConversationId,
  nonprofit,
  hasLoadedHistoryRef,
  prevConversationIdRef,
  hydrationRef,
  skipNextConversationSwitchHydrationRef,
  sendInFlightRef,
  setInput,
  setAttachment,
  setThinkingState,
  setStreamingIdx,
  setIsTyping,
  clearQueue,
  loadConversation,
  resetPersistedId,
  setMessages,
  setAssistantRuntime,
  assistantRuntime,
  buildWelcomeMessage,
  persistGreetingUsage,
}: UsePhilConversationSwitchEffectParams) {
  const assistantRuntimeRef = useRef(assistantRuntime);
  assistantRuntimeRef.current = assistantRuntime;
  const buildWelcomeMessageRef = useRef(buildWelcomeMessage);
  buildWelcomeMessageRef.current = buildWelcomeMessage;
  const persistGreetingUsageRef = useRef(persistGreetingUsage);
  persistGreetingUsageRef.current = persistGreetingUsage;

  useEffect(() => {
    // Records the conversation the shared store now reflects. Survives remounts via
    // hydrationRef so a later remount can recognize the store is already correct.
    const commit = (id: string | null) => {
      prevConversationIdRef.current = id;
      hydrationRef.current = { hasHydrated: true, hydratedConversationId: id };
    };

    if (skipNextConversationSwitchHydrationRef.current) {
      skipNextConversationSwitchHydrationRef.current = false;
      commit(activeConversationId);
      return;
    }

    if (!hasLoadedHistoryRef.current) return;

    if (sendInFlightRef.current) {
      commit(activeConversationId);
      return;
    }

    const prevId = prevConversationIdRef.current;
    if (prevId === activeConversationId) {
      return;
    }

    // Remount guard: a fresh mount (prevId === null) that points at the SAME
    // conversation the store already hydrated on a prior mount must NOT reset
    // ephemeral state or re-hydrate. Only a genuine switch (id actually changed,
    // so prevId is non-null) proceeds to the reset + re-hydration below.
    if (shouldSkipRemountRehydration(prevId, activeConversationId, hydrationRef.current)) {
      prevConversationIdRef.current = activeConversationId;
      return;
    }

    commit(activeConversationId);

    setInput('');
    setAttachment(null);
    setThinkingState({
      isActive: false,
      currentStep: '',
      logs: [],
      liveActivityLine: null,
      activityLog: [],
    });
    setStreamingIdx(-1);
    setIsTyping(false);

    clearQueue();

    if (!activeConversationId) {
      if (nonprofit?.id) {
        intelligenceApi
          .getAssistantRuntime({
            nonprofitId: nonprofit.id,
            assistantKey: 'phil',
            capabilityKey: 'org.strategy',
            conversationId: null,
          })
          .then((runtimeResult) => {
            if (runtimeResult?.data) {
              setAssistantRuntime((current: unknown) => {
                const cur = current as {
                  conversation?: { id?: string | null };
                  taskState?: { id?: string | null };
                } | null;
                const next = runtimeResult.data as {
                  conversation?: { id?: string | null };
                  taskState?: { id?: string | null };
                };
                const currentConversationId = cur?.conversation?.id || null;
                const nextConversationId = next.conversation?.id || null;
                const currentTaskId = cur?.taskState?.id || null;
                const nextTaskId = next.taskState?.id || null;
                if (currentConversationId === nextConversationId && currentTaskId === nextTaskId) {
                  return current as never;
                }
                return runtimeResult.data as never;
              });
            }
          })
          .catch(() => {});
      }
      // Fresh thread: empty until `PhilOpenerSeed` writes Phil's opening message.
      setMessages([]);
      resetPersistedId();
    } else {
      const selectedId = activeConversationId;
      void (async () => {
        const restored = await loadConversation(selectedId);
        if (prevConversationIdRef.current !== selectedId) return;

        const list = restored as unknown[];
        if (list && list.length > 0) {
          setMessages(list);
        } else {
          const rt = assistantRuntimeRef.current;
          const greeting = buildWelcomeMessageRef.current('daily', rt);
          void persistGreetingUsageRef.current(greeting.variantKey);
          setMessages([{ role: 'assistant', content: greeting.content, shouldType: true }]);
        }

        if (!nonprofit?.id) return;

        try {
          const runtimeResult = await intelligenceApi.getAssistantRuntime({
            nonprofitId: nonprofit.id,
            assistantKey: 'phil',
            capabilityKey: 'org.strategy',
            conversationId: selectedId,
          });
          if (prevConversationIdRef.current !== selectedId) return;

          if (runtimeResult?.data) {
            setAssistantRuntime((current: unknown) => {
              const cur = current as {
                conversation?: { id?: string | null };
                taskState?: { id?: string | null };
              } | null;
              const next = runtimeResult.data as {
                conversation?: { id?: string | null };
                taskState?: { id?: string | null };
              };
              const currentConversationId = cur?.conversation?.id || null;
              const nextConversationId = next.conversation?.id || null;
              const currentTaskId = cur?.taskState?.id || null;
              const nextTaskId = next.taskState?.id || null;
              if (currentConversationId === nextConversationId && currentTaskId === nextTaskId) {
                return current as never;
              }
              return runtimeResult.data as never;
            });
          }
        } catch {
          /* non-fatal: messages already visible */
        }
      })();
    }
  }, [
    activeConversationId,
    nonprofit?.id,
    resetPersistedId,
    clearQueue,
    loadConversation,
    hasLoadedHistoryRef,
    prevConversationIdRef,
    hydrationRef,
    skipNextConversationSwitchHydrationRef,
    sendInFlightRef,
    setInput,
    setAttachment,
    setThinkingState,
    setStreamingIdx,
    setIsTyping,
    setMessages,
    setAssistantRuntime,
  ]);
}
