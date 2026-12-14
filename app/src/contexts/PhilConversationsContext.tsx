import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { conversationIdsToArchiveForActiveLimit } from '../features/phil/components/chat-sidebar/chatSidebarUtils';
import type { WorkspaceFolderDisposition } from '../features/phil/contexts/philConversationTypes';
import { usePhilMemory } from '../features/phil/hooks/usePhilMemory';
import { setPhilConversationHydrationPrefetchHandler } from '../features/phil/utils/philConversationHydrationCache';
import {
  conversationLastSeenStorageKey,
  defaultWorkspaceStorageKey,
  parseFolderList,
  parseLastSeenMap,
  workspaceFoldersStorageKey,
} from './philConversationsStorage';
import { useWorkspace } from './WorkspaceContext';

interface PhilConversationsContextType {
  conversations: any[];
  setConversations: React.Dispatch<React.SetStateAction<any[]>>;
  activeConversationId: string | null;
  setActiveConversationId: React.Dispatch<React.SetStateAction<string | null>>;
  refreshConversations: () => Promise<void>;
  isLoaded: boolean;
  deleteConversation: (id: string) => void;
  /** Delete every conversation the user owns for this nonprofit, then reset thread state. */
  clearAllConversations: () => Promise<{ error: Error | null }>;
  renameConversation: (id: string, newTitle: string) => void;
  setConversationWorkspace: (id: string, workspaceLabel: string | null) => Promise<void>;
  archiveConversation: (id: string, archived: boolean) => Promise<void>;
  toggleConversationPin: (id: string, pinned: boolean) => Promise<void>;
  /** Label applied to newly started threads (sidebar + sessionStorage per org). */
  defaultWorkspaceLabel: string | null;
  setDefaultWorkspaceLabel: (label: string | null) => void;
  /** User-defined empty folder names (sessionStorage per org); merged with labels from chats. */
  workspaceFolders: string[];
  addWorkspaceFolder: (name: string) => void;
  removeWorkspaceFolder: (name: string) => void;
  removeWorkspaceFolderWithDisposition: (
    folderLabel: string,
    disposition: WorkspaceFolderDisposition,
  ) => Promise<void>;
  /** Owner-only: share thread read-only with everyone on the nonprofit who has Phil. */
  setConversationOrgShare: (id: string, shared: boolean) => Promise<void>;
  /** ISO timestamps: last server `updated_at` the user acknowledged for each thread (for unread). */
  lastSeenUpdatedAtById: Record<string, string>;
  /** Live: Phil main panel is actively working on this conversation id (typing / queue / thinking). */
  philWorkingConversationId: string | null;
  setPhilWorkingConversationId: React.Dispatch<React.SetStateAction<string | null>>;
  /** Conversation whose AI title was just generated; the Recents row types it once then clears it. */
  freshlyTitledConversationId: string | null;
  markConversationFreshlyTitled: (id: string) => void;
  clearFreshlyTitledConversation: (id: string) => void;
}

const PhilConversationsContext = createContext<PhilConversationsContextType | undefined>(undefined);

export const PhilConversationsProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const { nonprofitId } = useWorkspace() as any;
  const [conversations, setConversations] = useState<any[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [isLoaded, setIsLoaded] = useState(false);
  const [defaultWorkspaceLabel, setDefaultWorkspaceLabelState] = useState<string | null>(null);
  const [workspaceFolders, setWorkspaceFolders] = useState<string[]>([]);
  const [lastSeenUpdatedAtById, setLastSeenUpdatedAtById] = useState<Record<string, string>>({});
  const [philWorkingConversationId, setPhilWorkingConversationId] = useState<string | null>(null);
  const [freshlyTitledConversationId, setFreshlyTitledConversationId] = useState<string | null>(
    null,
  );

  const markConversationFreshlyTitled = useCallback((id: string) => {
    setFreshlyTitledConversationId(id);
  }, []);

  const clearFreshlyTitledConversation = useCallback((id: string) => {
    setFreshlyTitledConversationId((current) => (current === id ? null : current));
  }, []);

  const {
    loadAllConversations,
    prefetchConversation,
    deleteConversation: dbDelete,
    clearAllConversations: dbClearAll,
    updateConversationTitle,
    updateConversationState,
  } = usePhilMemory(nonprofitId);

  useEffect(() => {
    setPhilConversationHydrationPrefetchHandler((id) => {
      void prefetchConversation(id);
    });
    return () => setPhilConversationHydrationPrefetchHandler(null);
  }, [prefetchConversation]);

  const refreshConversations = useCallback(async () => {
    if (!nonprofitId) return;
    let dbConvos = await loadAllConversations();
    if (dbConvos && dbConvos.length > 0) {
      const overflow = conversationIdsToArchiveForActiveLimit(dbConvos);
      for (const id of overflow) {
        await updateConversationState(id, { archivedAt: new Date().toISOString() });
      }
      if (overflow.length > 0) {
        dbConvos = await loadAllConversations();
      }
      setConversations(dbConvos || []);
    }
    setIsLoaded(true);
  }, [nonprofitId, loadAllConversations, updateConversationState]);

  const persistLastSeen = useCallback(
    (next: Record<string, string>) => {
      const key = conversationLastSeenStorageKey(nonprofitId);
      if (!key) return;
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    [nonprofitId],
  );

  const deleteConversation = useCallback(
    (id: string) => {
      dbDelete(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      setLastSeenUpdatedAtById((prev) => {
        if (!prev[id]) return prev;
        const next = { ...prev };
        delete next[id];
        persistLastSeen(next);
        return next;
      });
      if (activeConversationId === id) {
        setActiveConversationId(null);
      }
    },
    [dbDelete, activeConversationId, persistLastSeen],
  );

  const clearAllConversations = useCallback(async (): Promise<{ error: Error | null }> => {
    const result = await dbClearAll();
    if (result?.error) return result;
    setConversations([]);
    setActiveConversationId(null);
    setLastSeenUpdatedAtById({});
    persistLastSeen({});
    return { error: null };
  }, [dbClearAll, persistLastSeen]);

  const renameConversation = useCallback(
    (id: string, newTitle: string) => {
      updateConversationTitle(id, newTitle);
      setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c)));
    },
    [updateConversationTitle],
  );

  const setConversationWorkspace = useCallback(
    async (id: string, workspaceLabel: string | null) => {
      const trimmed = workspaceLabel?.trim() || null;
      const result = await updateConversationState(id, { workspaceLabel: trimmed });
      if (result?.error) return;

      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, workspaceLabel: trimmed } : c)),
      );
    },
    [updateConversationState],
  );

  const archiveConversation = useCallback(
    async (id: string, archived: boolean) => {
      const nextArchivedAt = archived ? new Date().toISOString() : null;
      const result = await updateConversationState(id, { archivedAt: nextArchivedAt });
      if (result?.error) return;

      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === id ? { ...conversation, archivedAt: nextArchivedAt } : conversation,
        ),
      );

      if (archived && activeConversationId === id) {
        setActiveConversationId(null);
      }
    },
    [updateConversationState, activeConversationId],
  );

  const toggleConversationPin = useCallback(
    async (id: string, pinned: boolean) => {
      const nextPinnedAt = pinned ? new Date().toISOString() : null;
      const result = await updateConversationState(id, { pinnedAt: nextPinnedAt });
      if (result?.error) return;

      setConversations((prev) =>
        prev.map((conversation) =>
          conversation.id === id ? { ...conversation, pinnedAt: nextPinnedAt } : conversation,
        ),
      );
    },
    [updateConversationState],
  );

  useEffect(() => {
    if (nonprofitId) {
      refreshConversations();
    }
  }, [nonprofitId, refreshConversations]);

  useEffect(() => {
    const key = defaultWorkspaceStorageKey(nonprofitId);
    if (!key) {
      setDefaultWorkspaceLabelState(null);
      return;
    }
    try {
      const raw = sessionStorage.getItem(key);
      setDefaultWorkspaceLabelState(raw?.trim() || null);
    } catch {
      setDefaultWorkspaceLabelState(null);
    }
  }, [nonprofitId]);

  useEffect(() => {
    const key = workspaceFoldersStorageKey(nonprofitId);
    if (!key) {
      setWorkspaceFolders([]);
      return;
    }
    try {
      setWorkspaceFolders(parseFolderList(sessionStorage.getItem(key)));
    } catch {
      setWorkspaceFolders([]);
    }
  }, [nonprofitId]);

  useEffect(() => {
    const key = conversationLastSeenStorageKey(nonprofitId);
    if (!key) {
      setLastSeenUpdatedAtById({});
      return;
    }
    try {
      setLastSeenUpdatedAtById(parseLastSeenMap(sessionStorage.getItem(key)));
    } catch {
      setLastSeenUpdatedAtById({});
    }
  }, [nonprofitId]);

  useEffect(() => {
    const key = conversationLastSeenStorageKey(nonprofitId);
    if (!key || !isLoaded || conversations.length === 0) return;
    try {
      const raw = sessionStorage.getItem(key);
      if (raw != null && raw !== '{}') return;
      const seeded: Record<string, string> = {};
      conversations.forEach((c: { id?: string; date?: string | null }) => {
        if (c?.id && c?.date) seeded[c.id] = String(c.date);
      });
      if (Object.keys(seeded).length === 0) return;
      sessionStorage.setItem(key, JSON.stringify(seeded));
      setLastSeenUpdatedAtById((prev) => (Object.keys(prev).length > 0 ? prev : seeded));
    } catch {
      /* ignore */
    }
  }, [isLoaded, nonprofitId, conversations]);

  const activeConv = conversations.find((x: { id: string }) => x.id === activeConversationId);
  const activeUpdatedAt = activeConversationId && activeConv?.date ? String(activeConv.date) : null;

  useEffect(() => {
    if (!nonprofitId || !activeConversationId || !activeUpdatedAt) return;
    setLastSeenUpdatedAtById((prev) => {
      if (prev[activeConversationId] === activeUpdatedAt) return prev;
      const next = { ...prev, [activeConversationId]: activeUpdatedAt };
      persistLastSeen(next);
      return next;
    });
  }, [activeConversationId, activeUpdatedAt, nonprofitId, persistLastSeen]);

  const setDefaultWorkspaceLabel = useCallback(
    (label: string | null) => {
      const trimmed = label?.trim() || null;
      setDefaultWorkspaceLabelState(trimmed);
      const key = defaultWorkspaceStorageKey(nonprofitId);
      if (!key) return;
      try {
        if (trimmed) sessionStorage.setItem(key, trimmed);
        else sessionStorage.removeItem(key);
      } catch {
        /* ignore */
      }
    },
    [nonprofitId],
  );

  const persistFolders = useCallback(
    (next: string[]) => {
      const key = workspaceFoldersStorageKey(nonprofitId);
      if (!key) return;
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    [nonprofitId],
  );

  const addWorkspaceFolder = useCallback(
    (name: string) => {
      const t = name.trim();
      if (!t || t === 'General') return;
      setWorkspaceFolders((prev) => {
        if (prev.includes(t)) return prev;
        const next = [t, ...prev.filter((x) => x !== t)];
        persistFolders(next);
        return next;
      });
    },
    [persistFolders],
  );

  const removeWorkspaceFolder = useCallback(
    (name: string) => {
      const t = name.trim();
      if (!t || t === 'General') return;
      setWorkspaceFolders((prev) => {
        const next = prev.filter((x) => x !== t);
        persistFolders(next);
        return next;
      });
    },
    [persistFolders],
  );

  const removeWorkspaceFolderWithDisposition = useCallback(
    async (folderLabel: string, disposition: WorkspaceFolderDisposition) => {
      const label = folderLabel.trim();
      if (!label || label === 'General') return;
      const inFolder = conversations.filter(
        (c: { id?: string; archivedAt?: string | null; workspaceLabel?: string | null }) =>
          !c.archivedAt && String(c.workspaceLabel ?? '').trim() === label,
      );
      if (disposition === 'delete_all_conversations') {
        for (const c of inFolder) {
          if (c?.id) dbDelete(String(c.id));
        }
        const ids = new Set(inFolder.map((c: { id?: string }) => String(c.id)));
        setConversations((prev) => prev.filter((c: { id?: string }) => !ids.has(String(c.id))));
        setLastSeenUpdatedAtById((prev) => {
          const next = { ...prev };
          ids.forEach((id) => {
            delete next[id];
          });
          persistLastSeen(next);
          return next;
        });
        if (activeConversationId && ids.has(activeConversationId)) {
          setActiveConversationId(null);
        }
      } else {
        const ids = new Set(inFolder.map((c: { id?: string }) => String(c.id)));
        for (const c of inFolder) {
          if (c?.id) await updateConversationState(String(c.id), { workspaceLabel: null });
        }
        setConversations((prev) =>
          prev.map((c: { id?: string; workspaceLabel?: string | null }) =>
            ids.has(String(c.id)) ? { ...c, workspaceLabel: null } : c,
          ),
        );
      }
      removeWorkspaceFolder(label);
    },
    [
      conversations,
      dbDelete,
      updateConversationState,
      removeWorkspaceFolder,
      persistLastSeen,
      activeConversationId,
      setActiveConversationId,
      setConversations,
      setLastSeenUpdatedAtById,
    ],
  );

  const setConversationOrgShare = useCallback(
    async (id: string, shared: boolean) => {
      const result = await updateConversationState(id, { sharedWithOrg: shared });
      if (result?.error) return;
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, sharedWithOrg: shared } : c)),
      );
    },
    [updateConversationState],
  );

  return (
    <PhilConversationsContext.Provider
      value={{
        conversations,
        setConversations,
        activeConversationId,
        setActiveConversationId,
        refreshConversations,
        isLoaded,
        deleteConversation,
        clearAllConversations,
        renameConversation,
        setConversationWorkspace,
        archiveConversation,
        toggleConversationPin,
        defaultWorkspaceLabel,
        setDefaultWorkspaceLabel,
        workspaceFolders,
        addWorkspaceFolder,
        removeWorkspaceFolder,
        removeWorkspaceFolderWithDisposition,
        setConversationOrgShare,
        lastSeenUpdatedAtById,
        philWorkingConversationId,
        setPhilWorkingConversationId,
        freshlyTitledConversationId,
        markConversationFreshlyTitled,
        clearFreshlyTitledConversation,
      }}
    >
      {children}
    </PhilConversationsContext.Provider>
  );
};

export const usePhilConversations = () => {
  const context = useContext(PhilConversationsContext);
  if (context === undefined) {
    throw new Error('usePhilConversations must be used within a PhilConversationsProvider');
  }
  return context;
};
