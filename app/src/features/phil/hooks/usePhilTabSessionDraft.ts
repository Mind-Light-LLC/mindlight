import {
  useCallback,
  useEffect,
  useRef,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react';
import {
  clearTabSessionDraft,
  readTabSessionDraft,
  readTabSessionDraftSavedAt,
} from '@lib/tabSessionDraftStorage';
import { useTabSessionDraftPersistence } from '@hooks/useTabSessionDraftPersistence';
import {
  hydratePhilMessageFromStorage,
  serializePhilMessageForStorage,
  type PhilSerializedMessage,
} from '../utils/philMessageSerialization';
import {
  isConversationTitlePlaceholder,
  NEW_CONVERSATION_PLACEHOLDER_TITLE,
} from '../constants/conversationTitles';
import { summarizeFirstConversationAction } from '../utils/firstActionConversationTitle';

export const PHIL_TAB_DRAFT_KIND = 'phil';
export const PHIL_TAB_DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;
export const PHIL_SERVER_PERSIST_DEBOUNCE_MS = 2500;

export function buildPhilTabDraftStorageKey(orgId: string, userId: string) {
  return `mindlight_phil_tab_draft_${orgId}_${userId}`;
}

export type PhilTabDraftPayload = {
  orgId: string;
  userId: string;
  activeConversationId: string | null;
  input: string;
  lastDomain: string | null;
  messages: PhilSerializedMessage[];
  conversationStub: Record<string, unknown> | null;
};

type ConvRow = Record<string, unknown> & { id?: string };

export type UsePhilTabSessionDraftParams = {
  nonprofitId: string | undefined | null;
  userId: string | undefined | null;
  philBootstrapComplete: boolean;
  skipTabDraftRestore: boolean;
  messages: ConvRow[];
  setMessages: Dispatch<SetStateAction<unknown[]>>;
  input: string;
  setInput: Dispatch<SetStateAction<string>>;
  activeConversationId: string | null;
  setActiveConversationId: Dispatch<SetStateAction<string | null>>;
  lastDomain: string | null;
  setLastDomain: Dispatch<SetStateAction<string | null>>;
  conversations: ConvRow[];
  setConversations: Dispatch<SetStateAction<unknown[]>>;
  persistMessages: (
    msgs: unknown[],
    activeId: string,
    title: string,
    options?: Record<string, unknown>,
  ) => Promise<void | { error: Error | null }>;
  sendInFlightRef: MutableRefObject<boolean>;
  /** When tab draft restores `activeConversationId`, skip one DB reload from the convo-switch effect. */
  skipNextConversationSwitchHydrationRef: MutableRefObject<boolean>;
};

export function usePhilTabSessionDraft(params: UsePhilTabSessionDraftParams): void {
  const {
    nonprofitId,
    userId,
    philBootstrapComplete,
    skipTabDraftRestore,
    messages,
    setMessages,
    input,
    setInput,
    activeConversationId,
    setActiveConversationId,
    lastDomain,
    setLastDomain,
    conversations,
    setConversations,
    persistMessages,
    sendInFlightRef,
    skipNextConversationSwitchHydrationRef,
  } = params;

  const storageKey =
    nonprofitId && userId ? buildPhilTabDraftStorageKey(nonprofitId, userId) : null;

  const getSnapshot = useCallback((): PhilTabDraftPayload | null => {
    if (!nonprofitId || !userId) return null;
    const hasDraftText = Boolean(input.trim());
    const draftMessages = messages.filter(
      (m) => m.role === 'user' || m.role === 'assistant',
    ) as Record<string, unknown>[];
    if (!activeConversationId && draftMessages.length === 0 && !hasDraftText) {
      return null;
    }
    const stub =
      (conversations.find((c) => c.id === activeConversationId) as
        Record<string, unknown> | undefined) || null;
    return {
      orgId: nonprofitId,
      userId,
      activeConversationId,
      input,
      lastDomain,
      messages: draftMessages.map(serializePhilMessageForStorage),
      conversationStub: stub,
    };
  }, [nonprofitId, userId, messages, input, activeConversationId, lastDomain, conversations]);

  useTabSessionDraftPersistence({
    enabled: Boolean(storageKey && nonprofitId && userId),
    storageKey,
    kind: PHIL_TAB_DRAFT_KIND,
    getPayload: getSnapshot,
  });

  const restoreOnceRef = useRef(false);

  useEffect(() => {
    if (!philBootstrapComplete || !storageKey || !nonprofitId || !userId) return;
    if (restoreOnceRef.current) return;
    restoreOnceRef.current = true;

    if (skipTabDraftRestore) return;

    const draft = readTabSessionDraft<PhilTabDraftPayload>(storageKey, PHIL_TAB_DRAFT_KIND);
    if (!draft || draft.orgId !== nonprofitId || draft.userId !== userId) return;
    const savedAt = readTabSessionDraftSavedAt(storageKey);
    const savedMs = savedAt ? new Date(savedAt).getTime() : NaN;
    const age = Date.now() - savedMs;
    if (!Number.isFinite(age) || age > PHIL_TAB_DRAFT_MAX_AGE_MS) {
      clearTabSessionDraft(storageKey);
      return;
    }

    if (draft.activeConversationId) {
      skipNextConversationSwitchHydrationRef.current = true;
      setActiveConversationId(draft.activeConversationId);
      const exists = conversations.some((c) => c.id === draft.activeConversationId);
      if (!exists) {
        const stub = draft.conversationStub;
        if (stub && typeof stub.id === 'string') {
          setConversations((prev) => {
            const list = prev as ConvRow[];
            if (list.some((c) => c.id === stub.id)) return prev;
            return [stub, ...list];
          });
        } else {
          const firstDraftUser = draft.messages?.find(
            (m) =>
              m.role === 'user' && typeof m.content === 'string' && m.content.trim().length > 0,
          );
          const restoredTitle =
            typeof firstDraftUser?.content === 'string'
              ? summarizeFirstConversationAction({ userMessage: firstDraftUser.content })
              : NEW_CONVERSATION_PLACEHOLDER_TITLE;
          setConversations((prev) => {
            const list = prev as ConvRow[];
            const id = draft.activeConversationId as string;
            if (list.some((c) => c.id === id)) return prev;
            return [
              {
                id,
                title: restoredTitle,
                date: new Date().toISOString(),
                preview: '',
                modeKey: draft.lastDomain || 'phil',
                pinnedAt: null,
                archivedAt: null,
                workspaceLabel: null,
                ownerUserId: userId,
                sharedWithOrg: false,
              },
              ...list,
            ];
          });
        }
      }
    }

    if (typeof draft.input === 'string') {
      setInput(draft.input);
    }
    if (draft.lastDomain != null) {
      setLastDomain(draft.lastDomain);
    }
    if (draft.messages?.length) {
      setMessages(
        draft.messages.map((m) => hydratePhilMessageFromStorage(m as Record<string, unknown>)),
      );
    }

    clearTabSessionDraft(storageKey);
  }, [
    philBootstrapComplete,
    skipTabDraftRestore,
    storageKey,
    nonprofitId,
    userId,
    conversations,
    setActiveConversationId,
    setConversations,
    setInput,
    setLastDomain,
    setMessages,
    skipNextConversationSwitchHydrationRef,
  ]);

  useEffect(() => {
    if (!nonprofitId || !userId || !activeConversationId) return undefined;
    if (sendInFlightRef.current) return undefined;

    const hasUser = messages.some((m) => m.role === 'user');
    if (!hasUser) return undefined;

    const titleRow = conversations.find((c) => c.id === activeConversationId);
    const rawRowTitle = typeof titleRow?.title === 'string' ? titleRow.title : '';
    const firstUserMsg = messages.find(
      (m) => m.role === 'user' && typeof m.content === 'string' && m.content.trim().length > 0,
    );
    const title = !isConversationTitlePlaceholder(rawRowTitle)
      ? rawRowTitle
      : typeof firstUserMsg?.content === 'string'
        ? summarizeFirstConversationAction({ userMessage: firstUserMsg.content })
        : NEW_CONVERSATION_PLACEHOLDER_TITLE;
    const modeKey =
      (typeof titleRow?.modeKey === 'string' && titleRow.modeKey) || lastDomain || 'phil';
    const workspaceLabel =
      titleRow && 'workspaceLabel' in titleRow
        ? (titleRow.workspaceLabel as string | null)
        : undefined;

    const t = window.setTimeout(() => {
      if (sendInFlightRef.current) return;
      void persistMessages(messages, activeConversationId, title, {
        modeKey,
        ...(workspaceLabel !== undefined ? { workspaceLabel } : {}),
      });
    }, PHIL_SERVER_PERSIST_DEBOUNCE_MS);

    return () => window.clearTimeout(t);
  }, [
    messages,
    activeConversationId,
    nonprofitId,
    userId,
    conversations,
    lastDomain,
    persistMessages,
    sendInFlightRef,
  ]);
}
