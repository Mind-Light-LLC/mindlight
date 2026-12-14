import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
import PlaidWorkflowsSetup from '../../../components/PlaidWorkflowsSetup';
import { FINANCIAL_NEUTRAL_SURFACE } from '../../../theme/financialGlassTheme';

/**
 * The Plaid core-workflows sheet, lifted out of `IntegrationsTab` verbatim.
 *
 * A pure extraction: same markup, same tokens, moved because the tab file sat
 * one line under the 400 hard cap and had no room for the pasted-key connector
 * flow.
 *
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only, body scroll locked. The
 * card is untouched; only the dismissal mechanics changed.
 */

export interface PlaidWorkflowsModalProps {
  open: boolean;
  onClose: () => void;
  nonprofitId?: string | null;
  /** Truthy when a Plaid connection exists; drives the setup component's list. */
  plaidConnected: boolean;
}

export function PlaidWorkflowsModal({
  open,
  onClose,
  nonprofitId,
  plaidConnected,
}: PlaidWorkflowsModalProps): JSX.Element | null {
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, true);
  useFocusTrap(open, dialogRef);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'var(--ml-glass-overlay-scrim, rgba(0,0,0,0.6))',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: resolvedZIndex,
            }}
            onClick={onClose}
          >
            <motion.div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={{ scale: 0.9, y: 20 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                width: '90%',
                maxWidth: '600px',
                background: FINANCIAL_NEUTRAL_SURFACE.background,
                borderRadius: '24px',
                padding: '2rem',
                boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
                maxHeight: '90vh',
                overflowY: 'auto',
                outline: 'none',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1.5rem',
                }}
              >
                <div>
                  <h2
                    id={titleId}
                    style={{
                      fontSize: '1.5rem',
                      fontWeight: '800',
                      margin: 0,
                      color: 'var(--ml-color-text-primary, #111)',
                    }}
                  >
                    Plaid Core Workflows
                  </h2>
                  <p
                    style={{
                      color: 'var(--ml-color-text-muted, #666)',
                      fontSize: '0.9rem',
                      margin: '0.25rem 0 0',
                    }}
                  >
                    Configure advanced banking integration features
                  </p>
                </div>
                <button
                  onClick={onClose}
                  aria-label="Close"
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: 'var(--ml-color-text-muted, #999)',
                  }}
                >
                  <X size={24} />
                </button>
              </div>

              <PlaidWorkflowsSetup
                nonprofitId={nonprofitId}
                connections={plaidConnected ? [{ id: 'plaid' }] : []}
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
}

export default PlaidWorkflowsModal;
