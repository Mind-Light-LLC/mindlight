import { neutralGlass } from '@styles/accentGlass';
import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Globe, Pin } from 'lucide-react';
import type { PhilConversationSummary } from '../../types';
import { resolveConversationSidebarTitle } from '../../utils/conversationDisplayTitle';
import { requestPhilConversationHydrationPrefetch } from '../../utils/philConversationHydrationCache';
import type { ConversationAttention } from './chatSidebarUtils';
import { ConversationRowHoverCard } from './ConversationRowHoverCard';
import { ConversationRowOverflowMenu } from './ConversationRowOverflowMenu';
import { ConversationRowTitle } from './ConversationRowTitle';
import { ConversationRowTrailingRail } from './ConversationRowTrailingRail';
import { useConversationRowHoverCard } from './useConversationRowHoverCard';

const ROW_SHADOW_ACTIVE_REST = 'inset 3px 0 0 rgba(139, 108, 47, 0.78)';

type ConversationRowProps = {
  conversation: PhilConversationSummary;
  isActive: boolean;
  /** Phil main panel is streaming / thinking / queued for this thread. */
  isAgentWorking?: boolean;
  onDelete: (conversationId: string) => void;
  onRename: (conversationId: string, title: string) => void;
  onSelect: (conversationId: string) => void;
  onSetWorkspace: (conversationId: string, workspaceLabel: string | null) => void;
  onTogglePin: (conversationId: string, pinned: boolean) => void;
  onArchive?: (conversationId: string, archived: boolean) => void;
  attention: ConversationAttention;
  relativeUpdated: string;
  currentUserId?: string | null;
  onToggleOrgShare?: (conversationId: string, shared: boolean) => void;
};

const iconBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--ml-color-text-primary, #9CA3AF)',
  cursor: 'pointer',
  padding: '0.15rem',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '4px',
  flexShrink: 0,
};

const ConversationRow = ({
  conversation,
  isActive,
  isAgentWorking = false,
  onDelete,
  onRename,
  onSelect,
  onSetWorkspace,
  onTogglePin,
  onArchive,
  attention,
  relativeUpdated,
  currentUserId = null,
  onToggleOrgShare,
}: ConversationRowProps) => {
  const [isEditing, setIsEditing] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [draftTitle, setDraftTitle] = useState(resolveConversationSidebarTitle(conversation));
  const [menuOpen, setMenuOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const rowRef = useRef<HTMLDivElement>(null);

  const { hoverCardOpen, dismissHoverCard, rowPointerHandlers, hoverCardPointerHandlers } =
    useConversationRowHoverCard({
      closeTriggers: menuOpen || deleteConfirmOpen || isEditing,
    });

  // Keyed on the resolved label rather than the raw fields: the resolver reads only
  // conversation.title, so `preview` was never a real trigger, and depending on the
  // output means the draft re-syncs exactly when the displayed title changes.
  const resolvedTitle = resolveConversationSidebarTitle(conversation);

  useEffect(() => {
    setDraftTitle(resolvedTitle);
  }, [resolvedTitle]);

  const submitRename = () => {
    const nextTitle = draftTitle.trim();
    if (nextTitle) onRename(String(conversation.id), nextTitle);
    setIsEditing(false);
  };

  const { isUnread } = attention;

  const isRowOwner =
    !currentUserId || !conversation.ownerUserId || conversation.ownerUserId === currentUserId;

  const handleArchiveConfirmed = () => {
    if (!onArchive || !isRowOwner) return;
    dismissHoverCard();
    void onArchive(String(conversation.id), true);
  };

  const handleRestoreFromHover = () => {
    if (!onArchive || !isRowOwner) return;
    dismissHoverCard();
    void onArchive(String(conversation.id), false);
  };

  const isArchivedRow = Boolean(conversation.archivedAt);
  const displayTitle = resolveConversationSidebarTitle(conversation);

  return (
    <motion.div
      ref={rowRef}
      {...rowPointerHandlers}
      onMouseEnter={() => {
        if (!isActive) requestPhilConversationHydrationPrefetch(String(conversation.id));
      }}
      draggable={!isEditing && isRowOwner}
      onDragStart={
        ((e: React.DragEvent<HTMLDivElement>) => {
          if (isEditing) return;
          e.dataTransfer.setData('application/phil-conversation-id', String(conversation.id));
          e.dataTransfer.effectAllowed = 'move';
        }) as unknown as (event: MouseEvent | PointerEvent | TouchEvent) => void
      }
      initial={false}
      onHoverStart={() => setHovered(true)}
      onHoverEnd={() => setHovered(false)}
      style={{
        position: 'relative',
        borderRadius: '6px',
        border: '1px solid transparent',
        background: isActive
          ? 'var(--ml-color-accent-gold-soft, rgba(139, 108, 47, 0.1))'
          : hovered && !isEditing
            ? 'rgba(26, 26, 23, 0.05)'
            : isAgentWorking
              ? 'rgba(139, 108, 47, 0.05)'
              : 'transparent',
        boxShadow: isActive ? ROW_SHADOW_ACTIVE_REST : 'none',
        opacity: isArchivedRow ? 0.9 : 1,
        cursor: isEditing ? 'default' : 'grab',
        transition: 'background 120ms ease',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.2rem',
          padding: '0.22rem 0.2rem 0.22rem 0.15rem',
          minHeight: '1.75rem',
        }}
      >
        <span style={{ width: 2, flexShrink: 0 }} aria-hidden />

        {isEditing ? (
          <>
            <input
              autoFocus
              aria-label="Rename chat"
              onChange={(e) => setDraftTitle(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => {
                if (e.key === 'Enter') submitRename();
                if (e.key === 'Escape') setIsEditing(false);
              }}
              value={draftTitle}
              style={{
                flex: 1,
                minWidth: 0,
                borderRadius: '4px',
                border: '1px solid rgba(212, 175, 55, 0.35)',
                padding: '0.2rem 0.35rem',
                fontSize: '0.72rem',
                fontWeight: 600,
                outline: 'none',
              }}
            />
            <button
              type="button"
              aria-label="Save name"
              onClick={(e) => {
                e.stopPropagation();
                submitRename();
              }}
              style={{
                ...iconBtn,
                color: 'var(--ml-color-text-primary, #8B6C2F)',
              }}
            >
              <Check size={13} />
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              title={displayTitle}
              aria-label={displayTitle}
              onClick={() => onSelect(String(conversation.id))}
              style={{
                flex: 1,
                minWidth: 0,
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                display: 'flex',
                alignItems: 'center',
                gap: '0.3rem',
                padding: '0.05rem 0',
              }}
            >
              <ConversationRowTitle
                conversationId={String(conversation.id)}
                title={displayTitle}
                isUnread={isUnread}
                isActive={isActive}
              />
              {conversation.pinnedAt ? (
                <Pin
                  size={10}
                  color="var(--ml-color-text-primary, #8B6C2F)"
                  fill="var(--ml-color-text-primary, #8B6C2F)"
                  aria-hidden
                  style={{ flexShrink: 0 }}
                />
              ) : null}
              {conversation.sharedWithOrg ? (
                <Globe
                  size={11}
                  color="#2563EB"
                  aria-label="Shared with your organization"
                  style={{ flexShrink: 0 }}
                />
              ) : null}
            </button>

            <ConversationRowTrailingRail
              isAgentWorking={isAgentWorking}
              isUnread={isUnread}
              relativeUpdated={relativeUpdated}
              isRowOwner={isRowOwner}
              showActions={hovered || menuOpen}
              isEditing={false}
              onBeginRename={() => {
                setDraftTitle(resolveConversationSidebarTitle(conversation));
                setIsEditing(true);
                setMenuOpen(false);
                setDeleteConfirmOpen(false);
              }}
              onToggleMenu={() => setMenuOpen((o) => !o)}
            />
          </>
        )}
      </div>

      {deleteConfirmOpen && !isEditing ? (
        <div
          style={{
            margin: '0.15rem 0.25rem 0.35rem',
            padding: '0.45rem 0.5rem',
            borderRadius: '8px',
            border: '1px solid rgba(185, 28, 28, 0.2)',
            background: String(neutralGlass().background),
            display: 'grid',
            gap: '0.45rem',
          }}
        >
          <p
            style={{
              margin: 0,
              fontSize: '0.68rem',
              lineHeight: 1.45,
              color: 'var(--ml-color-danger-ink, #7f1d1d)',
            }}
          >
            Delete this chat permanently? This cannot be undone.
          </p>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setDeleteConfirmOpen(false);
              }}
              style={{
                borderRadius: '6px',
                border: '1px solid rgba(15, 23, 42, 0.12)',
                background: String(neutralGlass().background),
                color: 'var(--ml-color-text-primary, #374151)',
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.3rem 0.55rem',
                cursor: 'pointer',
              }}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(String(conversation.id));
                setDeleteConfirmOpen(false);
              }}
              style={{
                borderRadius: '6px',
                border: 'none',
                background: String(neutralGlass().background),
                color: '#fff',
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.3rem 0.55rem',
                cursor: 'pointer',
              }}
            >
              Delete
            </button>
          </div>
        </div>
      ) : null}

      <ConversationRowOverflowMenu
        conversation={conversation}
        menuOpen={menuOpen && !isEditing}
        onClose={() => setMenuOpen(false)}
        onBeginInlineDelete={() => setDeleteConfirmOpen(true)}
        onSetWorkspace={onSetWorkspace}
        onTogglePin={onTogglePin}
        onToggleOrgShare={onToggleOrgShare}
        isRowOwner={isRowOwner}
        rowRef={rowRef}
      />

      <ConversationRowHoverCard
        open={hoverCardOpen && !isEditing}
        rowRef={rowRef}
        conversation={conversation}
        relativeUpdated={relativeUpdated}
        isRowOwner={isRowOwner}
        pinned={Boolean(conversation.pinnedAt)}
        isArchived={isArchivedRow}
        onTogglePin={() => {
          void onTogglePin(String(conversation.id), !conversation.pinnedAt);
        }}
        onArchiveAfterConfirm={handleArchiveConfirmed}
        onRestore={handleRestoreFromHover}
        onCardPointerEnter={hoverCardPointerHandlers.onPointerEnter}
        onCardPointerLeave={hoverCardPointerHandlers.onPointerLeave}
        onDismiss={dismissHoverCard}
      />
    </motion.div>
  );
};

export default ConversationRow;
