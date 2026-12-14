import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { AlertTriangle, LogOut, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';

interface ConfirmLogoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  unsavedItems: string[];
}

/**
 * On the Modal contract since 2026-09-02 (D1.1a): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only. The card is untouched.
 */
const ConfirmLogoutModal: React.FC<ConfirmLogoutModalProps> = ({
  isOpen,
  onClose,
  onConfirm,
  unsavedItems,
}) => {
  const { t } = useTranslation('dashboard');
  const { t: tCommon } = useTranslation('common');
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  if (!isOpen || typeof document === 'undefined') return null;

  const UNSAVED_PREVIEW_LIMIT = 3;
  const topItems = unsavedItems.slice(0, UNSAVED_PREVIEW_LIMIT);
  const remainingCount = unsavedItems.length - UNSAVED_PREVIEW_LIMIT;
  const hasUnsaved = unsavedItems.length > 0;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0, 0, 0, 0.65)',
            backdropFilter: 'blur(12px)',
            zIndex: resolvedZIndex,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1.5rem',
          }}
          onClick={onClose}
        >
          <motion.div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#ffffff',
              borderRadius: '24px',
              width: '100%',
              maxWidth: '440px',
              boxShadow: '0 24px 64px rgba(0,0,0,0.2)',
              overflow: 'hidden',
              outline: 'none',
            }}
          >
            <div style={{ padding: '2rem 2rem 1.5rem', position: 'relative' }}>
              <button
                onClick={onClose}
                style={{
                  position: 'absolute',
                  top: '1.5rem',
                  right: '1.5rem',
                  background: 'rgba(0,0,0,0.04)',
                  border: 'none',
                  width: '32px',
                  height: '32px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  color: '#666',
                  transition: 'background 0.2s',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.08)')}
                onMouseLeave={(e) => (e.currentTarget.style.background = 'rgba(0,0,0,0.04)')}
              >
                <X size={16} />
              </button>

              <div
                style={{
                  width: '48px',
                  height: '48px',
                  borderRadius: '16px',
                  background: hasUnsaved ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0,0,0,0.04)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  marginBottom: '1.5rem',
                  color: hasUnsaved ? '#ef4444' : '#1a1a1a',
                }}
              >
                {hasUnsaved ? <AlertTriangle size={24} /> : <LogOut size={24} />}
              </div>

              <h2
                id={titleId}
                style={{
                  margin: '0 0 0.5rem',
                  fontSize: '1.35rem',
                  fontWeight: 800,
                  color: '#1a1a1a',
                  letterSpacing: '-0.02em',
                }}
              >
                {hasUnsaved ? t('logout.unsavedTitle') : t('logout.confirmTitle')}
              </h2>

              <p style={{ margin: 0, fontSize: '0.95rem', color: '#666', lineHeight: 1.5 }}>
                {hasUnsaved ? t('logout.unsavedBody') : t('logout.confirmBody')}
              </p>

              {hasUnsaved && (
                <div
                  style={{
                    marginTop: '1.25rem',
                    padding: '1rem',
                    background: 'rgba(239, 68, 68, 0.04)',
                    border: '1px solid rgba(239, 68, 68, 0.15)',
                    borderRadius: '12px',
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      color: '#ef4444',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em',
                      marginBottom: '0.5rem',
                    }}
                  >
                    {t('logout.unsavedWork')}
                  </div>
                  <ul
                    style={{
                      margin: 0,
                      padding: 0,
                      listStyle: 'none',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.4rem',
                    }}
                  >
                    {topItems.map((item, idx) => (
                      <li
                        key={idx}
                        style={{
                          fontSize: '0.9rem',
                          color: '#1a1a1a',
                          fontWeight: 600,
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.4rem',
                        }}
                      >
                        <div
                          style={{
                            width: '4px',
                            height: '4px',
                            borderRadius: '50%',
                            background: '#ef4444',
                          }}
                        />
                        {item}
                      </li>
                    ))}
                    {remainingCount > 0 && (
                      <li style={{ fontSize: '0.85rem', color: '#666', marginTop: '0.2rem' }}>
                        {t('logout.moreChanges', { count: remainingCount })}
                      </li>
                    )}
                  </ul>
                </div>
              )}
            </div>

            <div
              style={{
                padding: '1.25rem 2rem',
                background: '#fafafa',
                borderTop: '1px solid rgba(0,0,0,0.06)',
                display: 'flex',
                gap: '0.75rem',
                justifyContent: 'flex-end',
              }}
            >
              <button
                onClick={onClose}
                style={{
                  padding: '0.75rem 1.25rem',
                  borderRadius: '999px',
                  border: '1px solid rgba(0,0,0,0.1)',
                  background: '#ffffff',
                  color: '#1a1a1a',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#f5f5f5')}
                onMouseLeave={(e) => (e.currentTarget.style.background = '#ffffff')}
              >
                {t('logout.cancel')}
              </button>
              <button
                onClick={onConfirm}
                style={{
                  padding: '0.75rem 1.5rem',
                  borderRadius: '999px',
                  border: 'none',
                  background: '#1a1a1a',
                  color: '#ffffff',
                  fontSize: '0.9rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  transition: 'all 0.2s ease',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.4rem',
                }}
                onMouseEnter={(e) => (e.currentTarget.style.background = '#000000')}
                onMouseLeave={(e) => (e.currentTarget.style.background = '#1a1a1a')}
              >
                <LogOut size={16} />
                {hasUnsaved ? t('logout.logOutAnyhow') : tCommon('logOut')}
              </button>
            </div>
          </motion.div>
        </div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default ConfirmLogoutModal;
