import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import { Lock } from 'lucide-react';
import { accentGlass, neutralGlass } from '@styles/accentGlass';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';

interface QuietPhaseInfoModalProps {
  onClose: () => void;
}

/**
 * Mounted only while open (the dashboard wraps it in `AnimatePresence`), so the
 * overlay is registered for the life of the component.
 *
 * On the Modal contract since 2026-09-02 (D1.1b): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only. The card is untouched.
 */
export const QuietPhaseInfoModal = ({ onClose }: QuietPhaseInfoModalProps) => {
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
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        style={{
          position: 'fixed',
          inset: 0,
          ...neutralGlass(),
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: resolvedZIndex,
        }}
      >
        <motion.div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby={titleId}
          tabIndex={-1}
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          exit={{ scale: 0.95, opacity: 0 }}
          onClick={(e) => e.stopPropagation()}
          style={{
            ...neutralGlass(),
            padding: '2rem',
            borderRadius: '24px',
            maxWidth: '500px',
            boxShadow: '0 20px 50px rgba(0,0,0,0.2)',
            outline: 'none',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.75rem',
              marginBottom: '1.5rem',
            }}
          >
            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                background: 'rgba(37, 99, 235, 0.1)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Lock size={20} color="#2563EB" />
            </div>
            <h3 id={titleId} style={{ margin: 0, fontSize: '1.25rem', fontWeight: '800' }}>
              The Quiet Phase Strategy
            </h3>
          </div>

          <p
            style={{
              fontSize: '0.9rem',
              color: 'var(--ml-color-text-muted, #555)',
              lineHeight: '1.6',
              marginBottom: '1.5rem',
            }}
          >
            The <b>Quiet Phase</b> is the standard &quot;silent&quot; start to a capital campaign.
            Instead of announcing to the public immediately, you raise ~75% of your goal privately
            from major donors and board members.
          </p>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ fontWeight: '800', color: 'var(--ml-color-text-primary, #2563EB)' }}>
                01
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ml-color-text-muted, #666)' }}>
                Builds social proof by showing donors you&apos;re already 75% successful.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ fontWeight: '800', color: 'var(--ml-color-text-primary, #2563EB)' }}>
                02
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ml-color-text-muted, #666)' }}>
                Reduces risk of a public failure by securing &quot;hero&quot; gifts first.
              </div>
            </div>
            <div style={{ display: 'flex', gap: '1rem' }}>
              <div style={{ fontWeight: '800', color: 'var(--ml-color-text-primary, #2563EB)' }}>
                03
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--ml-color-text-muted, #666)' }}>
                Creates massive urgency when you finally go public for the last 25%.
              </div>
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: '100%',
              marginTop: '2rem',
              padding: '0.75rem',
              ...accentGlass('#2563EB'),
              color: '#fff',
              border: 'none',
              borderRadius: '12px',
              fontWeight: '700',
              cursor: 'pointer',
            }}
          >
            Got it
          </button>
        </motion.div>
      </motion.div>
    </ModalDepthContext.Provider>,
    document.body,
  );
};
