import React, { useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ShieldAlert, Zap, X, ChevronRight, Lock } from 'lucide-react';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { useNavigate } from 'react-router';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '@components/ui/modal/useModalContract';

interface TrialExpiredModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * TrialExpiredModal - Displayed when a user with an expired trial attempts to use
 * a premium feature or visits their dashboard.
 *
 * On the Modal contract since 2026-09-02 (D1.1a): portalled to `document.body`,
 * layered on the `modal` rung, labelled by its heading, focus trapped and
 * restored, Escape closes the topmost overlay only. `DashboardFrame` mounts it
 * with a no-op `onClose`, so there Escape and the scrim are deliberately inert.
 */
const TrialExpiredModal = ({ isOpen, onClose }: TrialExpiredModalProps) => {
  const { isAdminOrFounder } = useWorkspace();
  const navigate = useNavigate();
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(isOpen, depth);
  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, true);
  useFocusTrap(isOpen, dialogRef);

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.85)',
            backdropFilter: 'blur(8px)',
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
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.9, opacity: 0, y: 20 }}
            style={{
              background: '#fff',
              width: '100%',
              maxWidth: '500px',
              borderRadius: '28px',
              overflow: 'hidden',
              position: 'relative',
              boxShadow: '0 24px 64px rgba(0,0,0,0.4)',
              outline: 'none',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hero Section */}
            <div
              style={{
                background: 'linear-gradient(135deg, #1a1a1a 0%, #333 100%)',
                padding: '3rem 2rem',
                textAlign: 'center',
                position: 'relative',
              }}
            >
              <div
                style={{
                  width: '72px',
                  height: '72px',
                  background: 'rgba(212, 175, 55, 0.1)',
                  borderRadius: '20px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '0 auto 1.5rem',
                  border: '1px solid rgba(212, 175, 55, 0.2)',
                }}
              >
                <ShieldAlert size={36} color="#D4AF37" />
              </div>

              <h2
                id={titleId}
                style={{ color: '#fff', margin: 0, fontSize: '1.75rem', fontWeight: '900' }}
              >
                Your Pro Trial <span style={{ color: '#D4AF37' }}>Has Ended</span>
              </h2>
              <p style={{ color: '#aaa', marginTop: '0.75rem', fontSize: '1rem', lineHeight: 1.5 }}>
                Your organization&apos;s 14-day premium trial has concluded. Upgrade to maintain
                access to your advanced features.
              </p>
            </div>

            {/* Feature Recall */}
            <div style={{ padding: '2rem' }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '1rem',
                  marginBottom: '2rem',
                }}
              >
                {[
                  {
                    icon: <Zap size={18} color="#D4AF37" />,
                    label: 'Financial Cloud Sync (QuickBooks/Plaid)',
                  },
                  { icon: <Lock size={18} color="#D4AF37" />, label: 'Advanced Team Management' },
                  {
                    icon: <Zap size={18} color="#D4AF37" />,
                    label: 'AI Grant Narrative Generator',
                  },
                ].map((f, i) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '8px',
                        background: 'rgba(212, 175, 55, 0.05)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {f.icon}
                    </div>
                    <span style={{ fontSize: '0.95rem', fontWeight: '600', color: '#333' }}>
                      {f.label}
                    </span>
                  </div>
                ))}
              </div>

              {isAdminOrFounder ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <motion.button
                    whileHover={{ scale: 1.02 }}
                    whileTap={{ scale: 0.98 }}
                    onClick={() => {
                      navigate('/dashboard/billing');
                      onClose();
                    }}
                    style={{
                      background: 'linear-gradient(135deg, #D4AF37, #B8962E)',
                      color: '#fff',
                      border: 'none',
                      padding: '1.25rem',
                      borderRadius: '16px',
                      fontSize: '1rem',
                      fontWeight: '800',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '0.75rem',
                      boxShadow: '0 8px 24px rgba(212,175,55,0.25)',
                    }}
                  >
                    Activate Mind Light Pro <ChevronRight size={20} />
                  </motion.button>

                  <button
                    onClick={onClose}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#888',
                      fontSize: '0.9rem',
                      fontWeight: '600',
                      cursor: 'pointer',
                      padding: '0.5rem',
                    }}
                  >
                    Continue with Limited Free Plan
                  </button>
                </div>
              ) : (
                <div
                  style={{
                    background: '#f8f8f8',
                    padding: '1.5rem',
                    borderRadius: '16px',
                    textAlign: 'center',
                  }}
                >
                  <p style={{ margin: 0, fontSize: '0.9rem', color: '#666', lineHeight: 1.5 }}>
                    Please contact your organization&apos;s administrator or founder to upgrade to
                    Mind Light Pro.
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={onClose}
              aria-label="Close"
              style={{
                position: 'absolute',
                top: '1.5rem',
                right: '1.5rem',
                background: 'rgba(255,255,255,0.1)',
                border: 'none',
                borderRadius: '50%',
                width: '32px',
                height: '32px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#fff',
                cursor: 'pointer',
              }}
            >
              <X size={18} />
            </button>
          </motion.div>
        </motion.div>
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default TrialExpiredModal;
