import { neutralGlass } from '@styles/accentGlass';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import ConversationRow from './ConversationRow';
import { computeConversationAttention, formatSidebarRelativeTime } from './chatSidebarUtils';
import { SidebarConversationsStickyBar } from './SidebarConversationsStickyBar';
import {
  SIDEBAR_CHAT_VIEWPORT_ROW_PX_COMPACT,
  SIDEBAR_CHAT_VIEWPORT_ROW_PX_DEFAULT,
} from './chatSidebarLayout';
import { useSidebarConversationBuckets } from './useSidebarConversationBuckets';
import { SidebarArchivedConversationSection } from './SidebarArchivedConversationSection';
import { SidebarConversationsScrollPane } from './SidebarConversationsScrollPane';
import type { PhilConversationSummary } from '../../types';

type SidebarConversationsPanelProps = {
  conversations: PhilConversationSummary[];
  activeId: string | null;
  collapsed: boolean;
  onNew: () => void;
  onSelect: (conversationId: string) => void;
  currentUserId?: string | null;
  density?: 'default' | 'compact';
  /** When true, the primary “New conversation” row is omitted (shown elsewhere, e.g. above Conversations). */
  hideInlineNewConversation?: boolean;
  /** When set, caps list height to ~this many rows; omit for flex fill inside a constrained parent. */
  conversationListViewportRows?: number | null;
};

/** Sidebar conversation chrome uses solid black for scan contrast on warm paper. */
const INK = 'var(--ml-color-text-primary, #1a1a17)';

export default function SidebarConversationsPanel({
  conversations,
  activeId,
  collapsed,
  onNew,
  onSelect,
  currentUserId = null,
  density = 'default',
  hideInlineNewConversation = false,
  conversationListViewportRows = null,
}: SidebarConversationsPanelProps) {
  const {
    deleteConversation,
    clearAllConversations,
    renameConversation,
    setConversationWorkspace,
    toggleConversationPin,
    archiveConversation,
    setConversationOrgShare,
    lastSeenUpdatedAtById,
    philWorkingConversationId,
    workspaceFolders,
    addWorkspaceFolder,
  } = usePhilConversations();
  const confirm = useConfirmDialog();

  const [folderDraft, setFolderDraft] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);
  const [conversationFilter, setConversationFilter] = useState('');
  const [clearingAll, setClearingAll] = useState(false);
  const pendingScrollFolderRef = useRef<string | null>(null);

  const {
    needle,
    filteredConversations,
    archivedConversations,
    visibleArchived,
    pinned,
    recentUnpinned,
    folderLabels,
    byFolderLabel,
    visibleActiveCount,
  } = useSidebarConversationBuckets(conversations, workspaceFolders, conversationFilter);

  const compact = density === 'compact';

  // Count only threads this user owns, since clearAllConversations is scoped
  // server-side to the signed-in user and never touches org-shared rows owned
  // by teammates. With no known user id, fall back to the full list (the API
  // still scopes to the authenticated user).
  const ownedConversationCount = currentUserId
    ? conversations.filter((c) => c.ownerUserId === currentUserId).length
    : conversations.length;

  const handleClearAllChats = async () => {
    if (clearingAll || ownedConversationCount === 0) return;
    const noun = ownedConversationCount === 1 ? 'chat' : 'chats';
    const confirmed = await confirm({
      title: 'Delete all chats?',
      message: `Delete all ${ownedConversationCount} ${noun}? This can't be undone.`,
      confirmLabel: 'Delete all',
      variant: 'danger',
    });
    if (!confirmed) return;
    setClearingAll(true);
    void clearAllConversations().finally(() => setClearingAll(false));
  };

  const rowPx = compact
    ? SIDEBAR_CHAT_VIEWPORT_ROW_PX_COMPACT
    : SIDEBAR_CHAT_VIEWPORT_ROW_PX_DEFAULT;
  let listViewportMaxPx: number | undefined;
  if (conversationListViewportRows != null && conversationListViewportRows > 0) {
    listViewportMaxPx = conversationListViewportRows * rowPx;
  }

  const renderRows = (rows: PhilConversationSummary[]) =>
    rows.map((conversation) => (
      <ConversationRow
        key={conversation.id}
        conversation={conversation}
        isActive={activeId === conversation.id}
        isAgentWorking={philWorkingConversationId === conversation.id}
        attention={computeConversationAttention(conversation, lastSeenUpdatedAtById, activeId)}
        relativeUpdated={formatSidebarRelativeTime(conversation.date)}
        onDelete={deleteConversation}
        onRename={renameConversation}
        onSelect={onSelect}
        onSetWorkspace={(id, label) => {
          void setConversationWorkspace(id, label);
        }}
        onTogglePin={(id, pinnedFlag) => {
          void toggleConversationPin(id, pinnedFlag);
        }}
        currentUserId={currentUserId}
        onToggleOrgShare={(id, shared) => {
          void setConversationOrgShare(id, shared);
        }}
        onArchive={(id, archived) => {
          void archiveConversation(id, archived);
        }}
      />
    ));

  const onDropToWorkspace = (conversationId: string, workspaceLabel: string | null) => {
    void setConversationWorkspace(conversationId, workspaceLabel);
  };

  const submitFolder = () => {
    const t = folderDraft.trim();
    if (!t) return;
    if (workspaceFolders.includes(t)) return;
    pendingScrollFolderRef.current = t;
    addWorkspaceFolder(t);
    setFolderDraft('');
    setComposerOpen(false);
  };

  const folderRefs = useRef<Record<string, HTMLDivElement | null>>({});

  useLayoutEffect(() => {
    const label = pendingScrollFolderRef.current;
    if (!label) return;
    const el = folderRefs.current[label];
    if (!el) return;
    pendingScrollFolderRef.current = null;
    el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [workspaceFolders]);

  if (collapsed) {
    return (
      <button
        type="button"
        onClick={onNew}
        style={{
          width: '100%',
          height: '3rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: '16px',
          border: '1px solid var(--ml-color-border-subtle, rgba(15, 23, 42, 0.06))',
          background: 'var(--ml-color-bg-surface, rgba(255, 255, 255, 0.92))',
          color: 'var(--ml-color-accent-gold, #8B6C2F)',
          cursor: 'pointer',
        }}
        title="New conversation"
      >
        <Plus size={16} />
      </button>
    );
  }

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: compact ? '0.35rem' : '0.45rem',
        minHeight: 0,
        flex: '1 1 0%',
        overflow: 'hidden',
      }}
    >
      {!hideInlineNewConversation ? (
        <button
          type="button"
          onClick={onNew}
          style={{
            alignSelf: 'flex-start',
            border: 'none',
            background: 'transparent',
            padding: '0.25rem 0.15rem',
            cursor: 'pointer',
            fontSize: '0.78rem',
            fontWeight: 650,
            color: INK,
            textAlign: 'left',
          }}
        >
          New conversation
        </button>
      ) : null}

      <SidebarConversationsStickyBar
        filter={conversationFilter}
        onFilterChange={setConversationFilter}
      />

      {needle && visibleActiveCount === 0 && filteredConversations.length > 0 ? (
        <div
          role="status"
          style={{
            padding: '0.45rem 0.35rem',
            fontSize: '0.7rem',
            lineHeight: 1.45,
            color: 'var(--ml-color-text-primary, #57534e)',
            borderRadius: '8px',
            border: '1px dashed rgba(15, 23, 42, 0.1)',
            background: String(neutralGlass().background),
          }}
        >
          No chats match “{needle}”.
          {visibleArchived.length > 0 ? ` ${visibleArchived.length} in archived below.` : null}
        </div>
      ) : null}

      <SidebarConversationsScrollPane
        rowViewportMaxPx={listViewportMaxPx}
        pinned={pinned}
        recentUnpinned={recentUnpinned}
        folderLabels={folderLabels}
        byFolderLabel={byFolderLabel}
        archivedConversationsLen={archivedConversations.length}
        filteredConversationsLen={filteredConversations.length}
        conversationListViewportRows={conversationListViewportRows ?? null}
        composerOpen={composerOpen}
        setComposerOpen={setComposerOpen}
        folderDraft={folderDraft}
        setFolderDraft={setFolderDraft}
        submitFolder={submitFolder}
        folderRefs={folderRefs}
        onDropToWorkspace={onDropToWorkspace}
        renderRows={renderRows}
        footer={
          <SidebarArchivedConversationSection
            archivedTotalCount={archivedConversations.length}
            visibleArchived={visibleArchived}
            needleActive={needle.length > 0}
            renderRows={renderRows}
          />
        }
      />

      {ownedConversationCount > 0 ? (
        <button
          type="button"
          onClick={handleClearAllChats}
          disabled={clearingAll}
          title="Delete all of your chats for this nonprofit"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
            alignSelf: 'flex-start',
            flexShrink: 0,
            border: 'none',
            background: 'transparent',
            padding: '0.3rem 0.15rem',
            cursor: clearingAll ? 'default' : 'pointer',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: clearingAll
              ? 'var(--ml-color-text-primary, #a8a29e)'
              : 'var(--ml-color-text-primary, #9f6b63)',
            textAlign: 'left',
            opacity: clearingAll ? 0.7 : 1,
          }}
          onMouseEnter={(e) => {
            if (!clearingAll) e.currentTarget.style.color = '#b91c1c';
          }}
          onMouseLeave={(e) => {
            if (!clearingAll) e.currentTarget.style.color = 'var(--ml-color-text-primary, #9f6b63)';
          }}
        >
          <Trash2 size={13} strokeWidth={2} aria-hidden />
          {clearingAll ? 'Clearing chats…' : 'Clear all chats'}
        </button>
      ) : null}
    </div>
  );
}
