import React, { useCallback, useId, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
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
import { buildClaimPath } from '@lib/claimFlow';

interface ServiceDetailModalProps {
  activeServiceModal: string | null;
  setActiveServiceModal: (v: string | null) => void;
  setActiveTab: (tab: string) => void;
  navigate: (path: string) => void;
}

const SERVICES: Record<string, { title: string; color: string; body: React.ReactNode }> = {
  financial: {
    title: 'Financial Management',
    color: '#22c55e',
    body: "Financial oversight bridging your accounting software and dashboard. Generate board report drafts, review reconciliation workflows, and visualize your nonprofit's financial health for compliance and operational transparency.",
  },
  grant: {
    title: 'Grant Management',
    color: '#D4AF37',
    body: (
      <>
        We utilize a proprietary <strong>Agentic Workflow</strong> to intelligently procure and
        analyze hidden grant opportunities dynamically, surfacing hyper-relevant data that no other
        provider can give you. Plus, our Pro plan empowers you with the unique ability to auto-write
        comprehensive grant proposals tailored precisely to each funder.
      </>
    ),
  },
  donor: {
    title: 'Donor Intelligence',
    color: '#ef4444',
    body: 'Leveraging deep integration with the 990-PF tax database, we decode historical tax returns and massive foundation signals to uncover the correct funders for your exact mission. Confidently understand giving capacities, past grantees, and philanthropic focus areas before you even begin your outreach.',
  },
  campaign: {
    title: 'Campaigns',
    color: '#3b82f6',
    body: 'Strategize, run, and complete multi-year capital campaigns. Build targeted prospect lists, manage sensitive quiet phases, natively track incoming multi-year pledges, and construct flexible, dynamic case builders to ensure your critical campaigns successfully cross the finish line.',
  },
};

const TAB_FOR_SERVICE: Record<string, string> = {
  financial: 'financials',
  grant: 'grants',
  donor: 'donors',
  campaign: 'campaigns',
};

/**
 * The demo dashboard's "what is this module" card.
 *
 * On the Modal contract since 2026-09-02 (D1.1c): portalled to `document.body`
 * (it rendered inside the dashboard at z-index 99999), layered on the `modal`
 * rung, a dialog labelled by the module title, focus on the first control and
 * restored to the opener on close, Tab kept inside, body scroll locked, Escape
 * closing the topmost overlay only. The card and its copy are untouched.
 */
const ServiceDetailModal = ({
  activeServiceModal,
  setActiveServiceModal,
  setActiveTab,
  navigate,
}: ServiceDetailModalProps) => {
  const open = Boolean(activeServiceModal);
  const service = activeServiceModal ? SERVICES[activeServiceModal] : undefined;
  const close = useCallback(() => setActiveServiceModal(null), [setActiveServiceModal]);
  const cardRef = useRef<HTMLDivElement>(null);
  const firstControlRef = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex('modal');
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, close, true);
  useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = cardRef.current
      ? (focusableWithin(cardRef.current)[0] ?? null)
      : null;
  }, [open]);
  useFocusTrap(open, cardRef, firstControlRef);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <AnimatePresence>
        {activeServiceModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.6)',
              backdropFilter: 'blur(10px)',
              zIndex: resolvedZIndex,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '1rem',
            }}
          >
            <motion.div
              ref={cardRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              tabIndex={-1}
              initial={{ scale: 0.9, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.9, y: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: '#fff',
                borderRadius: '24px',
                padding: '3rem',
                maxWidth: '600px',
                width: '100%',
                textAlign: 'center',
                position: 'relative',
                boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
                outline: 'none',
              }}
            >
              {service ? (
                <>
                  <h2
                    id={titleId}
                    style={{
                      fontSize: '2rem',
                      fontWeight: '900',
                      color: service.color,
                      marginBottom: '1rem',
                    }}
                  >
                    {service.title}
                  </h2>
                  <p style={{ fontSize: '1.1rem', color: '#444', lineHeight: '1.7' }}>
                    {service.body}
                  </p>
                </>
              ) : null}

              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '1rem',
                  marginTop: '2.5rem',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab(TAB_FOR_SERVICE[activeServiceModal]);
                    setActiveServiceModal(null);
                  }}
                  style={{
                    width: '100%',
                    padding: '1rem 2.5rem',
                    background: '#111',
                    border: 'none',
                    borderRadius: '50px',
                    fontSize: '1rem',
                    fontWeight: '800',
                    color: '#fff',
                    cursor: 'pointer',
                    transition: '0.2s',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.background = '#333';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.background = '#111';
                  }}
                >
                  Got it. Explore Module
                </button>

                <div
                  style={{
                    width: '100%',
                    borderTop: '1px solid #eee',
                    marginTop: '1rem',
                    paddingTop: '1.5rem',
                  }}
                >
                  <p
                    style={{
                      fontSize: '0.9rem',
                      color: '#666',
                      marginBottom: '1rem',
                      fontWeight: '600',
                    }}
                  >
                    Ready to implement this in the real world?
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveServiceModal(null);
                      navigate(buildClaimPath({ source: 'dashboard_service_modal' }));
                    }}
                    style={{
                      padding: '0.8rem 2rem',
                      background: 'linear-gradient(135deg, #FFDF00 0%, #D4AF37 100%)',
                      border: 'none',
                      borderRadius: '50px',
                      fontSize: '0.95rem',
                      fontWeight: '800',
                      color: '#000',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(212, 175, 55, 0.2)',
                      transition: 'all 0.2s',
                      width: '100%',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = 'translateY(-2px)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = 'translateY(0)';
                    }}
                  >
                    Become a Pro Partner, $79/mo
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

export default ServiceDetailModal;
