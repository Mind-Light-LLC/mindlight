import { neutralGlass } from '@styles/accentGlass';
import React, { useEffect, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Globe, Pin, Trash2 } from 'lucide-react';
import { useConfirmDialog } from '@components/ui/ConfirmDialog';
import type { PhilConversationSummary } from '../../types';

const MENU_WIDTH_PX = 184;

type ConversationRowOverflowMenuProps = {
  conversation: PhilConversationSummary;
  menuOpen: boolean;
  onClose: () => void;
  onBeginInlineDelete: () => void;
  onSetWorkspace: (conversationId: string, workspaceLabel: string | null) => void;
  onTogglePin: (conversationId: string, pinned: boolean) => void;
  onToggleOrgShare?: (conversationId: string, shared: boolean) => void;
  isRowOwner: boolean;
  rowRef: React.RefObject<HTMLDivElement | null>;
};

const menuBtn: React.CSSProperties = {
  background: 'transparent',
  border: 'none',
  color: 'var(--ml-color-text-primary, #9CA3AF)',
  cursor: 'pointer',
  padding: '0.2rem',
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  borderRadius: '6px',
};

export const ConversationRowOverflowMenu = ({
  conversation,
  menuOpen,
  onClose,
  onBeginInlineDelete,
  onSetWorkspace,
  onTogglePin,
  onToggleOrgShare,
  isRowOwner,
  rowRef,
}: ConversationRowOverflowMenuProps) => {
  const confirm = useConfirmDialog();
  const [workspaceDraft, setWorkspaceDraft] = useState(
    String(conversation.workspaceLabel || '').trim(),
  );
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setWorkspaceDraft(String(conversation.workspaceLabel || '').trim());
  }, [conversation.workspaceLabel]);

  useLayoutEffect(() => {
    if (!menuOpen || !rowRef.current) return undefined;
    const place = () => {
      const el = rowRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const left = Math.min(
        Math.max(8, rect.right - MENU_WIDTH_PX),
        window.innerWidth - MENU_WIDTH_PX - 8,
      );
      setCoords({ top: rect.bottom + 4, left });
    };
    place();
    window.addEventListener('resize', place);
    return () => window.removeEventListener('resize', place);
  }, [menuOpen, rowRef]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const close = (e: MouseEvent) => {
      if (rowRef.current && !rowRef.current.contains(e.target as Node)) {
        const t = e.target as HTMLElement;
        if (t.closest('[data-phil-chat-overflow-root="true"]')) return;
        onClose();
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menuOpen, onClose, rowRef]);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onScroll = () => onClose();
    window.addEventListener('scroll', onScroll, true);
    return () => window.removeEventListener('scroll', onScroll, true);
  }, [menuOpen, onClose]);

  if (!menuOpen || !mounted || typeof document === 'undefined') return null;

  if (!isRowOwner) {
    return null;
  }

  const applyWorkspace = () => {
    const next = workspaceDraft.trim();
    onSetWorkspace(String(conversation.id), next.length ? next : null);
    onClose();
  };

  const menu = (
    <div
      role="menu"
      data-phil-chat-overflow-root="true"
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
        width: MENU_WIDTH_PX,
        zIndex: 12000,
        minWidth: `${MENU_WIDTH_PX}px`,
        padding: '0.45rem',
        borderRadius: '10px',
        border: '1px solid rgba(15, 23, 42, 0.08)',
        background: String(neutralGlass().background),
        boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)',
        display: 'grid',
        gap: '0.45rem',
      }}
    >
      <div
        style={{
          fontSize: '0.62rem',
          fontWeight: 700,
          color: 'var(--ml-color-text-primary, #6b7280)',
          letterSpacing: '0.01em',
        }}
      >
        Folder
      </div>
      <input
        aria-label="Folder name"
        onChange={(e) => setWorkspaceDraft(e.target.value)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === 'Enter') applyWorkspace();
        }}
        placeholder="e.g. Spring Gala, Annual fund"
        value={workspaceDraft}
        style={{
          width: '100%',
          borderRadius: '8px',
          border: '1px solid rgba(15, 23, 42, 0.1)',
          padding: '0.35rem 0.45rem',
          fontSize: '0.72rem',
        }}
      />
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          applyWorkspace();
        }}
        style={{
          border: 'none',
          borderRadius: '8px',
          background: 'rgba(212, 175, 55, 0.14)',
          color: 'var(--ml-color-text-primary, #6B5A2E)',
          fontSize: '0.68rem',
          fontWeight: 800,
          padding: '0.35rem',
          cursor: 'pointer',
        }}
      >
        Save to folder
      </button>
      <div
        style={{
          height: '1px',
          background: 'rgba(15, 23, 42, 0.06)',
          margin: '0.1rem 0',
        }}
      />
      {onToggleOrgShare ? (
        <button
          type="button"
          role="menuitem"
          onClick={async (e) => {
            e.stopPropagation();
            const next = !conversation.sharedWithOrg;
            if (next) {
              const ok = await confirm({
                title: 'Share this thread?',
                message:
                  'Share this thread read-only with teammates on this nonprofit who have Phil? They can read it but cannot post here.',
                confirmLabel: 'Share',
                variant: 'info',
              });
              if (!ok) return;
            }
            onToggleOrgShare(String(conversation.id), next);
            onClose();
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background = 'rgba(29, 78, 216, 0.08)';
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background = 'transparent';
          }}
          style={{
            ...menuBtn,
            justifyContent: 'flex-start',
            gap: '0.45rem',
            width: '100%',
            fontSize: '0.72rem',
            fontWeight: 600,
            color: 'var(--ml-color-text-primary, #1D4ED8)',
          }}
        >
          <Globe size={14} />
          {conversation.sharedWithOrg ? 'Stop org share' : 'Share read-only with org'}
        </button>
      ) : null}
      <button
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          onTogglePin(String(conversation.id), !conversation.pinnedAt);
          onClose();
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(15, 23, 42, 0.06)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
        style={{
          ...menuBtn,
          justifyContent: 'flex-start',
          gap: '0.45rem',
          width: '100%',
          fontSize: '0.72rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-primary, #374151)',
        }}
      >
        <Pin size={14} />
        {conversation.pinnedAt ? 'Unpin' : 'Pin'}
      </button>
      <button
        type="button"
        role="menuitem"
        onClick={(e) => {
          e.stopPropagation();
          onClose();
          onBeginInlineDelete();
        }}
        onMouseEnter={(e) => {
          e.currentTarget.style.background = 'rgba(185, 28, 28, 0.09)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.background = 'transparent';
        }}
        style={{
          ...menuBtn,
          justifyContent: 'flex-start',
          gap: '0.45rem',
          width: '100%',
          fontSize: '0.72rem',
          fontWeight: 600,
          color: 'var(--ml-color-text-primary, #B91C1C)',
        }}
      >
        <Trash2 size={14} />
        Delete
      </button>
    </div>
  );

  return createPortal(menu, document.body);
};
