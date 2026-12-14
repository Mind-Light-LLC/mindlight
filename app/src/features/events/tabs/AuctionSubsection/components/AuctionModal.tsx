import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';
import type { AuctionModalProps } from '../types';
import { EVENT_WORKSPACE_TOKENS as T } from '../../../theme/workspaceTokens';

/**
 * The one frame every auction dialog (add, edit, pick, declare, delete, return)
 * renders through. Mounted only while open, so the overlay is registered for
 * the life of the component.
 *
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its title, focus trapped and
 * restored, Escape closes the topmost overlay only. The card is untouched.
 */
export function AuctionModal({ title, children, onClose }: AuctionModalProps) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(true, depth);
  useScrollLock(true);
  useEscapeToClose(true, overlayId, onClose, true);
  useFocusTrap(true, dialogRef);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <div
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: T.scrim,
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: resolvedZIndex,
          padding: '1rem',
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          style={{
            background: T.card,
            borderRadius: '16px',
            width: '100%',
            maxWidth: '540px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
            display: 'flex',
            flexDirection: 'column',
            outline: 'none',
          }}
        >
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '1.5rem',
              borderBottom: `1px solid ${T.borderSubtle}`,
            }}
          >
            <h3
              id={titleId}
              style={{ fontSize: '1.25rem', fontWeight: '800', color: T.bgApp, margin: 0 }}
            >
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              style={{
                background: 'none',
                border: 'none',
                cursor: 'pointer',
                color: T.muted,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <X size={20} />
            </button>
          </div>
          <div style={{ padding: '1.5rem' }}>{children}</div>
        </div>
      </div>
    </ModalDepthContext.Provider>,
    document.body,
  );
}
