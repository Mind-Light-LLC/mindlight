import { brand } from '@styles/palette';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import React, { useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import { focusableWithin } from '@components/ui/modal/overlayRuntime';
import type { WorkspaceFolderDisposition } from '../../contexts/philConversationTypes';

export type WorkspaceFolderDeleteModalProps = {
  open: boolean;
  folderLabel: string;
  conversationCount: number;
  onClose: () => void;
  onConfirmEmptyFolder: () => void;
  onConfirmDisposition: (disposition: WorkspaceFolderDisposition) => void | Promise<void>;
};

const secondaryButton: React.CSSProperties = {
  padding: '0.45rem 0.9rem',
  borderRadius: 10,
  border: '1px solid rgba(0,0,0,0.12)',
  background: 'transparent',
  cursor: 'pointer',
  fontWeight: 700,
  fontSize: '0.78rem',
};

/**
 * Removing a sidebar folder: confirm empty removals, or choose whether to wipe vs relocate chats.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its title, focus on the first
 * control and restored to the opener on close, Escape and the scrim cancel,
 * Escape closing the topmost overlay only.
 */
export function WorkspaceFolderDeleteModal({
  open,
  folderLabel,
  conversationCount,
  onClose,
  onConfirmEmptyFolder,
  onConfirmDisposition,
}: WorkspaceFolderDeleteModalProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, true);
  useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, [open]);
  useFocusTrap(open, cardRef, firstControlRef);

  if (!open || typeof document === 'undefined') return null;

  const hasChats = conversationCount > 0;
  const plural = conversationCount === 1 ? 'conversation' : 'conversations';

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        role="presentation"
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: resolvedZIndex,
          background: 'rgba(15, 15, 18, 0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
        }}
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={{
            maxWidth: 440,
            width: '100%',
            borderRadius: 16,
            padding: '1.25rem 1.35rem',
            background: 'var(--ml-color-surface-elevated, #fffdf8)',
            border: '1px solid rgba(15, 23, 42, 0.1)',
            boxShadow: '0 18px 48px rgba(0,0,0,0.18)',
            boxSizing: 'border-box',
            outline: 'none',
          }}
        >
          <h2
            id={titleId}
            style={{
              margin: '0 0 0.55rem',
              fontSize: '1.02rem',
              fontWeight: 800,
              color: 'var(--ml-color-text-primary, #111827)',
            }}
          >
            {hasChats ? 'Delete folder' : 'Remove folder'} &ldquo;{folderLabel}&rdquo;
          </h2>
          <p
            style={{
              margin: '0 0 1rem',
              fontSize: '0.8rem',
              lineHeight: 1.55,
              color: 'var(--ml-color-text-primary, #44403c)',
            }}
          >
            {hasChats
              ? `This folder contains ${conversationCount} ${plural}. Should we delete those threads forever, or move them to Home before removing the folder?`
              : 'Remove this empty folder?'}
          </p>
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
              alignItems: 'stretch',
            }}
          >
            {hasChats ? (
              <>
                <button
                  type="button"
                  onClick={() => void onConfirmDisposition('delete_all_conversations')}
                  style={{
                    padding: '0.5rem 0.95rem',
                    borderRadius: 10,
                    border: 'none',
                    background: String(neutralGlass().background),
                    color: '#fff',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: '0.78rem',
                  }}
                >
                  Delete folder and all conversations
                </button>
                <button
                  type="button"
                  onClick={() => void onConfirmDisposition('move_conversations_to_recent')}
                  style={{
                    padding: '0.5rem 0.95rem',
                    borderRadius: 10,
                    border: '1px solid rgba(110, 90, 50, 0.35)',
                    background: 'rgba(198, 159, 78, 0.12)',
                    color: 'var(--ml-color-text-primary, #3f3527)',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: '0.78rem',
                  }}
                >
                  Move conversations to Home, then remove folder
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    ...secondaryButton,
                    padding: '0.45rem 0.95rem',
                    color: 'var(--ml-color-text-primary, #57534e)',
                  }}
                >
                  Cancel
                </button>
              </>
            ) : (
              <div
                style={{
                  display: 'flex',
                  gap: '0.55rem',
                  justifyContent: 'flex-end',
                  flexWrap: 'wrap',
                }}
              >
                <button type="button" onClick={onClose} style={secondaryButton}>
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={onConfirmEmptyFolder}
                  style={{
                    padding: '0.45rem 0.9rem',
                    borderRadius: 10,
                    border: 'none',
                    background: String(accentGlass(brand.gold).background),
                    color: '#fff',
                    cursor: 'pointer',
                    fontWeight: 800,
                    fontSize: '0.78rem',
                  }}
                >
                  Remove folder
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
