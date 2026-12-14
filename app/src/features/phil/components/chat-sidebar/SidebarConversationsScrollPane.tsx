import { neutralGlass } from '@styles/accentGlass';
import React, { type Dispatch, type MutableRefObject, type SetStateAction } from 'react';
import { Plus } from 'lucide-react';
import { WorkspaceFolderSection } from './WorkspaceFolderSection';
import { SIDEBAR_TITLE_TEXT_INSET } from './chatSidebarLayout';
import type { PhilConversationSummary } from '../../types';

type SidebarConversationsScrollPaneProps = {
  rowViewportMaxPx: number | undefined;
  pinned: PhilConversationSummary[];
  recentUnpinned: PhilConversationSummary[];
  folderLabels: string[];
  byFolderLabel: Map<string, PhilConversationSummary[]>;
  archivedConversationsLen: number;
  filteredConversationsLen: number;
  conversationListViewportRows: number | null;
  composerOpen: boolean;
  setComposerOpen: Dispatch<SetStateAction<boolean>>;
  folderDraft: string;
  setFolderDraft: Dispatch<SetStateAction<string>>;
  submitFolder: () => void;
  folderRefs: MutableRefObject<Record<string, HTMLDivElement | null>>;
  onDropToWorkspace: (conversationId: string, workspaceLabel: string | null) => void;
  renderRows: (rows: PhilConversationSummary[]) => React.ReactNode[];
  footer?: React.ReactNode;
};

const INK = 'var(--ml-color-text-primary, #1a1a17)';

/** Pinned chats, folders, and Home threads in a clipped scroll region (~N rows tall). */
export function SidebarConversationsScrollPane({
  rowViewportMaxPx,
  pinned,
  recentUnpinned,
  folderLabels,
  byFolderLabel,
  archivedConversationsLen,
  filteredConversationsLen,
  conversationListViewportRows,
  composerOpen,
  setComposerOpen,
  folderDraft,
  setFolderDraft,
  submitFolder,
  folderRefs,
  onDropToWorkspace,
  renderRows,
  footer = null,
}: SidebarConversationsScrollPaneProps) {
  return (
    <div
      aria-label={
        conversationListViewportRows != null && conversationListViewportRows > 0
          ? `Conversation list (${conversationListViewportRows} threads visible height, scroll for more)`
          : 'Conversation list'
      }
      data-phil-chat-sidebar-scroll
      role="region"
      style={{
        flex: rowViewportMaxPx != null ? '0 1 auto' : '1 1 0%',
        minHeight: 0,
        maxHeight: rowViewportMaxPx != null ? rowViewportMaxPx : undefined,
        display: 'flex',
        flexDirection: 'column',
        gap: '0.35rem',
        overflowY: 'auto',
        overflowX: 'hidden',
        paddingRight: '0.18rem',
        scrollbarGutter: 'stable',
        scrollbarWidth: 'thin',
      }}
    >
      {pinned.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.28rem' }}>
          <div
            style={{
              fontSize: '0.62rem',
              fontWeight: 800,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              color: INK,
              paddingLeft: SIDEBAR_TITLE_TEXT_INSET,
            }}
          >
            Pinned
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
            {renderRows(pinned)}
          </div>
        </div>
      ) : null}

      {pinned.length > 0 ? (
        <div
          aria-hidden
          style={{
            height: 1,
            margin: '0.1rem 0 0.15rem',
            background: 'rgba(15, 23, 42, 0.06)',
          }}
        />
      ) : null}

      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.35rem',
          padding: '0.1rem 0',
          paddingLeft: SIDEBAR_TITLE_TEXT_INSET,
          color: INK,
        }}
      >
        <button
          type="button"
          title="Add folder"
          aria-label="Add folder"
          onClick={() => setComposerOpen((o) => !o)}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            cursor: 'pointer',
            color: INK,
            display: 'flex',
            alignItems: 'center',
          }}
        >
          <Plus size={15} strokeWidth={2.25} />
        </button>
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          style={{
            border: 'none',
            background: 'transparent',
            padding: 0,
            cursor: 'pointer',
            fontSize: '0.74rem',
            fontWeight: 600,
            color: INK,
          }}
        >
          New folder
        </button>
      </div>

      {composerOpen ? (
        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            aria-label="Folder name"
            placeholder="Folder name"
            value={folderDraft}
            onChange={(e) => setFolderDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') submitFolder();
            }}
            style={{
              flex: 1,
              minWidth: '6rem',
              borderRadius: '8px',
              border: '1px solid rgba(15, 23, 42, 0.1)',
              background: String(neutralGlass().background),
              padding: '0.38rem 0.5rem',
              fontSize: '0.72rem',
              color: 'var(--ml-color-text-primary, #111827)',
            }}
          />
          <button
            type="button"
            onClick={submitFolder}
            style={{
              borderRadius: '8px',
              border: '1px solid rgba(15, 23, 42, 0.12)',
              background: 'rgba(15, 23, 42, 0.05)',
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '0.38rem 0.55rem',
              cursor: 'pointer',
              color: 'var(--ml-color-text-primary, #0f172a)',
            }}
          >
            Add
          </button>
        </div>
      ) : null}

      {filteredConversationsLen === 0 &&
      folderLabels.length === 0 &&
      archivedConversationsLen === 0 ? (
        <div
          style={{
            padding: '0.85rem 0.5rem',
            textAlign: 'center',
            borderRadius: '10px',
            border: '1px dashed rgba(15, 23, 42, 0.08)',
            fontSize: '0.72rem',
            color: INK,
            lineHeight: 1.45,
          }}
        >
          No conversations yet. Start with New conversation.
        </div>
      ) : (
        <>
          {folderLabels.map((folder) => (
            <WorkspaceFolderSection
              key={folder}
              ref={(node) => {
                folderRefs.current[folder] = node;
              }}
              label={folder}
              folderKey={folder}
              conversationCount={(byFolderLabel.get(folder) ?? []).length}
              isGeneral={false}
              onDropConversation={onDropToWorkspace}
            >
              {renderRows(byFolderLabel.get(folder) ?? [])}
            </WorkspaceFolderSection>
          ))}

          <WorkspaceFolderSection
            label="Home"
            folderKey="General"
            conversationCount={recentUnpinned.length}
            isGeneral
            onDropConversation={onDropToWorkspace}
          >
            {renderRows(recentUnpinned)}
          </WorkspaceFolderSection>
        </>
      )}
      {footer}
    </div>
  );
}
