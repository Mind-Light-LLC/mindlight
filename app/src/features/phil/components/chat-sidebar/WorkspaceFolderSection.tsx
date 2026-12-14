import React, { forwardRef, useState } from 'react';
import { MoreVertical } from 'lucide-react';
import { usePhilConversations } from '@contexts/PhilConversationsContext';
import type { WorkspaceFolderDisposition } from '../../contexts/philConversationTypes';
import { WorkspaceFolderDeleteModal } from './WorkspaceFolderDeleteModal';
import { SIDEBAR_TITLE_TEXT_INSET } from './chatSidebarLayout';

type WorkspaceFolderSectionProps = {
  /** Row title (“Home” for the General bucket). */
  label: string;
  /** Internal bucket id: `General` or the named folder string. */
  folderKey: string;
  isGeneral: boolean;
  conversationCount: number;
  onDropConversation: (conversationId: string, workspaceLabel: string | null) => void;
  children: React.ReactNode;
};

export const WorkspaceFolderSection = forwardRef<HTMLDivElement, WorkspaceFolderSectionProps>(
  function WorkspaceFolderSection(
    { label, folderKey, isGeneral, conversationCount, onDropConversation, children },
    ref,
  ) {
    const [over, setOver] = useState(false);
    const [headerHovered, setHeaderHovered] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const childCount = React.Children.count(children);

    const { removeWorkspaceFolder, removeWorkspaceFolderWithDisposition } = usePhilConversations();

    const canManageFolder = !isGeneral && Boolean(folderKey && folderKey !== 'General');

    const handleDragOver = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'move';
      setOver(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
      const related = e.relatedTarget as Node | null;
      if (related && e.currentTarget.contains(related)) return;
      setOver(false);
    };

    const handleDrop = (e: React.DragEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setOver(false);
      const id = e.dataTransfer.getData('application/phil-conversation-id');
      if (!id) return;
      onDropConversation(id, isGeneral ? null : folderKey);
    };

    const runDisposition = async (disposition: WorkspaceFolderDisposition) => {
      await removeWorkspaceFolderWithDisposition(folderKey, disposition);
      setConfirmOpen(false);
    };

    const handleConfirmEmptyFolder = () => {
      removeWorkspaceFolder(folderKey);
      setConfirmOpen(false);
    };

    const modalFolderTitle = folderKey !== 'General' ? folderKey : label;

    return (
      <div
        ref={ref}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        style={{
          display: 'grid',
          gap: '0.2rem',
          borderRadius: '6px',
          padding: '0.2rem 0',
          border: over ? '1px dashed rgba(15, 23, 42, 0.22)' : '1px solid transparent',
          background: over ? 'rgba(15, 23, 42, 0.04)' : 'transparent',
          transition: 'border-color 0.15s ease, background 0.15s ease',
        }}
      >
        <div
          onMouseEnter={() => setHeaderHovered(true)}
          onMouseLeave={() => setHeaderHovered(false)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.35rem',
            padding: '0.05rem 0.15rem 0.1rem',
          }}
        >
          <div
            style={{
              fontSize: '0.65rem',
              fontWeight: 700,
              letterSpacing: '0.01em',
              color: 'var(--ml-color-text-primary, #1a1a17)',
              paddingLeft: SIDEBAR_TITLE_TEXT_INSET,
            }}
          >
            {label}
          </div>
          {canManageFolder ? (
            <button
              type="button"
              title="Folder options"
              aria-label={`Folder options for ${folderKey}`}
              onClick={(e) => {
                e.stopPropagation();
                setConfirmOpen(true);
              }}
              style={{
                border: 'none',
                background: headerHovered ? 'rgba(15, 23, 42, 0.06)' : 'transparent',
                color: 'var(--ml-color-text-primary, #9CA3AF)',
                cursor: 'pointer',
                padding: '0.12rem',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                borderRadius: '4px',
                opacity: headerHovered ? 1 : 0.45,
                transition: 'opacity 0.14s ease, background 0.14s ease',
              }}
            >
              <MoreVertical size={14} aria-hidden strokeWidth={2.5} />
            </button>
          ) : null}
        </div>
        <div
          style={{
            display: 'grid',
            gap: '0.08rem',
            paddingLeft: '0.2rem',
            borderLeft: '2px solid rgba(15, 23, 42, 0.06)',
            marginLeft: '0.15rem',
            minHeight: childCount === 0 ? '2.25rem' : undefined,
          }}
        >
          {childCount === 0 ? (
            <div
              style={{
                fontSize: '0.62rem',
                color: 'var(--ml-color-text-primary, #C4C4C4)',
                padding: '0.35rem 0 0.15rem',
                fontStyle: 'italic',
              }}
            >
              Drop chats here
            </div>
          ) : (
            children
          )}
        </div>

        <WorkspaceFolderDeleteModal
          open={confirmOpen && canManageFolder}
          folderLabel={modalFolderTitle}
          conversationCount={conversationCount}
          onClose={() => setConfirmOpen(false)}
          onConfirmEmptyFolder={handleConfirmEmptyFolder}
          onConfirmDisposition={(d) => void runDisposition(d)}
        />
      </div>
    );
  },
);
