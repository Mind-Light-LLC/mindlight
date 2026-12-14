import {
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import { intelligenceApi } from '@api';
import type { PhilMessage, PhilConversationSummary } from '../types';
import type { PhilPendingHandoff } from './philHandoff';

const PHIL_HANDOFF_STORAGE_KEY = 'mindlight_phil_handoff';

const readPhilHandoff = (): Record<string, unknown> | null => {
  try {
    const raw = sessionStorage.getItem(PHIL_HANDOFF_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const clearPhilHandoff = () => {
  try {
    sessionStorage.removeItem(PHIL_HANDOFF_STORAGE_KEY);
  } catch {
    /* ignore */
  }
};

export type UsePhilBootstrapParams = {
  nonprofitId: string | undefined;
  hasLoadedHistoryRef: MutableRefObject<boolean>;
  pendingPhilHandoffRef: MutableRefObject<PhilPendingHandoff | null>;
  setInput: (update: SetStateAction<string>) => void;
  setLastDomain: Dispatch<SetStateAction<string | null>>;
  setConversations: Dispatch<SetStateAction<PhilConversationSummary[]>>;
  setActiveConversationId: Dispatch<SetStateAction<string | null>>;
  setMessages: (update: SetStateAction<PhilMessage[]>) => void;
  setAssistantRuntime: Dispatch<SetStateAction<unknown>>;
  setPhilBootstrapComplete: (v: boolean) => void;
  setSkipPhilTabDraftRestore: (v: boolean) => void;
  loadAllConversations: () => Promise<PhilConversationSummary[]>;
  /** Archive oldest active threads when over limit (matches sidebar refresh behavior). */
  normalizeLoadedConversations: (
    rows: PhilConversationSummary[],
  ) => Promise<PhilConversationSummary[]>;
  /** Latest sidebar-selected thread — skip default greeting so {@link usePhilConversationSwitchEffect} owns hydration. */
  activeConversationIdRef: MutableRefObject<string | null>;
};

export function usePhilBootstrap({
  nonprofitId,
  hasLoadedHistoryRef,
  pendingPhilHandoffRef,
  setInput,
  setLastDomain,
  setConversations,
  setActiveConversationId,
  setMessages,
  setAssistantRuntime,
  setPhilBootstrapComplete,
  setSkipPhilTabDraftRestore,
  loadAllConversations,
  normalizeLoadedConversations,
  activeConversationIdRef,
}: UsePhilBootstrapParams) {
  /**
   * The island sheet unmounts PhilView for "All conversations" while the runtime call below is
   * still in flight. Its setters write the message store every Phil surface shares, and its
   * `activeConversationIdRef` stops updating once it unmounts, so a late result would read "no
   * thread" and wipe the conversation the user picked on the next mount. Tracked per mount, not
   * per effect run, so StrictMode's replayed effect does not cancel the one bootstrap that
   * `hasLoadedHistoryRef` lets through.
   */
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (hasLoadedHistoryRef.current) return;
    if (!nonprofitId) return;
    hasLoadedHistoryRef.current = true;

    const conversationAtStart = activeConversationIdRef.current;

    void (async () => {
      const handoff = readPhilHandoff();
      if (handoff?.modeKey && typeof handoff.modeKey === 'string') {
        setLastDomain(handoff.modeKey);
      }
      const shouldAttachPending =
        Boolean(handoff?.sourceContext) || handoff?.submitImmediately === true;
      if (shouldAttachPending) {
        pendingPhilHandoffRef.current = {
          prompt: typeof handoff?.prompt === 'string' ? handoff.prompt : null,
          modeKey: typeof handoff?.modeKey === 'string' ? handoff.modeKey : null,
          sourceContext:
            handoff.sourceContext && typeof handoff.sourceContext === 'object'
              ? (handoff.sourceContext as Record<string, unknown>)
              : null,
          submitImmediately: handoff?.submitImmediately === true,
        };
      }
      if (
        handoff?.prompt &&
        typeof handoff.prompt === 'string' &&
        handoff.submitImmediately !== true
      ) {
        setInput(handoff.prompt);
      }

      const [dbConvos, runtimeResult] = await Promise.all([
        loadAllConversations(),
        intelligenceApi.getAssistantRuntime({
          nonprofitId,
          assistantKey: 'phil',
          capabilityKey: 'org.strategy',
        }),
      ]);
      if (!mountedRef.current) return;
      const cappedConvos =
        dbConvos && dbConvos.length > 0 ? await normalizeLoadedConversations(dbConvos) : [];
      if (!mountedRef.current) return;
      if (cappedConvos.length > 0) {
        setConversations(cappedConvos);
      }
      if (runtimeResult?.data) {
        setAssistantRuntime(runtimeResult.data);
      }

      const handoffNavigatesChat =
        Boolean(handoff?.conversationId) ||
        (Boolean(handoff?.openLatest) && cappedConvos.length > 0);
      setSkipPhilTabDraftRestore(
        handoffNavigatesChat ||
          Boolean(typeof handoff?.prompt === 'string' && handoff.prompt.trim()) ||
          Boolean(handoff?.sourceContext) ||
          handoff?.submitImmediately === true,
      );

      if (activeConversationIdRef.current !== conversationAtStart) {
        // The user picked a thread while this was loading; the switch effect owns hydration.
        clearPhilHandoff();
        setPhilBootstrapComplete(true);
        return;
      }

      if (handoff?.conversationId && typeof handoff.conversationId === 'string') {
        clearPhilHandoff();
        setActiveConversationId(handoff.conversationId);
        setPhilBootstrapComplete(true);
        return;
      }

      if (handoff?.openLatest && cappedConvos.length > 0) {
        clearPhilHandoff();
        setActiveConversationId(cappedConvos[0].id);
        setPhilBootstrapComplete(true);
        return;
      }

      clearPhilHandoff();
      if (activeConversationIdRef.current) {
        setPhilBootstrapComplete(true);
        return;
      }
      /**
       * A fresh thread starts empty. Phil's opening message is written by
       * `PhilOpenerSeed` once pending approvals and runtime memory have loaded,
       * so it can say what is waiting and what we were last working on.
       */
      setMessages([]);
      setPhilBootstrapComplete(true);
    })();
  }, [
    nonprofitId,
    loadAllConversations,
    hasLoadedHistoryRef,
    pendingPhilHandoffRef,
    activeConversationIdRef,
    setInput,
    setLastDomain,
    setConversations,
    setActiveConversationId,
    setMessages,
    setAssistantRuntime,
    setPhilBootstrapComplete,
    setSkipPhilTabDraftRestore,
    normalizeLoadedConversations,
  ]);
}
