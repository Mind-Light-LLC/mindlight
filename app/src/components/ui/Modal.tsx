import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  usePrefersReducedMotion,
  useScrollLock,
} from './modal/useModalContract';
import type { ModalLayer } from './modal/overlayRuntime';
import {
  gutterFor,
  SIZE_MAX_WIDTH,
  VARIANTS,
  type ModalSize,
  type ModalVariant,
} from './modal/modalStyles';
import {
  ModalBody,
  ModalFooter,
  ModalHeader,
  ModalTitleContext,
  type ModalBodyProps,
  type ModalFooterProps,
  type ModalHeaderProps,
} from './modal/ModalSlots';

/**
 * Modal primitive with compound slots, and the app's overlay dismissal
 * contract.
 *
 * Using it buys you, by construction and not by convention:
 *
 * - **A portal to `document.body`.** The workspace content column is a
 *   stacking context (`DashboardFrame` renders `<main style="position:
 *   relative; z-index: 1">`), so an overlay mounted inside it is trapped on
 *   root layer 1 and no z-index value can lift it out. Portalling is the only
 *   fix.
 * - **Layering from the token scale.** Callers name a rung (`layer`), never a
 *   number, and a nested dialog auto-promotes above its parent.
 * - **Escape closes the topmost overlay only**, so an inner dialog cannot take
 *   its parent down with it.
 * - **A true backdrop click.** The backdrop is a sibling of the card, the card
 *   stops propagation, and the handler ignores anything but the backdrop
 *   itself.
 * - **Focus trap and focus restore** on close.
 * - **`aria-modal` plus a labelled `role="dialog"`.** `Modal.Header` wires
 *   `aria-labelledby` for you.
 * - **A reference-counted body scroll lock**, so out-of-order teardown can
 *   never leave the page unscrollable.
 * - **`prefers-reduced-motion`** respected: no transform or fade animation.
 *
 * **A dismissal that does not depend on an animation finishing.** The moment
 * `isOpen` goes false the container is `pointer-events: none`, and a watchdog
 * removes the presence node outright if the exit has not completed. Both halves
 * are load-bearing; see EXIT_WATCHDOG_MS.
 *
 * ```tsx
 * <Modal isOpen={open} onClose={close} size="md">
 *   <Modal.Header title="Edit profile" icon={UserCog} onClose={close} />
 *   <Modal.Body>…</Modal.Body>
 *   <Modal.Footer align="end">…</Modal.Footer>
 * </Modal>
 * ```
 */

/**
 * How long a close may spend animating out before the overlay is removed
 * regardless.
 *
 * The exit is driven by `requestAnimationFrame`, and rAF is not a promise the
 * browser always keeps: a hidden tab stops delivering frames entirely, and a
 * blocked main thread delays them arbitrarily. A presence node whose exit never
 * resolves is a full-viewport node sitting over the page, which is what "the
 * whole screen froze and I could not click anything" actually is. Measured in a
 * real browser with frames stopped: the node persisted indefinitely at
 * `pointer-events: auto` and hit-testing the page kept returning the backdrop.
 *
 * Generous on purpose. The card's spring settles well inside this, so in the
 * normal case the watchdog fires against an already-empty AnimatePresence and
 * costs one no-op render.
 */
const EXIT_WATCHDOG_MS = 1000;

export type { ModalSize, ModalVariant, ModalLayer };
export type { ModalHeaderProps, ModalBodyProps, ModalFooterProps };

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  size?: ModalSize;
  variant?: ModalVariant;
  /**
   * Which named rung of the `zIndex` token scale to paint on. Nested modals
   * are promoted above their parent automatically, so this rarely needs
   * setting. There is deliberately no numeric escape hatch.
   */
  layer?: ModalLayer;
  preventBackdropClose?: boolean;
  preventEscClose?: boolean;
  initialFocusRef?: React.RefObject<HTMLElement>;
  className?: string;
  children: React.ReactNode;
  'aria-label'?: string;
  'aria-labelledby'?: string;
}

export const Modal: React.FC<ModalProps> & {
  Header: React.FC<ModalHeaderProps>;
  Body: React.FC<ModalBodyProps>;
  Footer: React.FC<ModalFooterProps>;
} = ({
  isOpen,
  onClose,
  size = 'md',
  variant = 'default',
  layer = 'workspaceWindow',
  preventBackdropClose = false,
  preventEscClose = false,
  initialFocusRef,
  className,
  children,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
}) => {
  const dialogRef = useRef<HTMLDivElement>(null);
  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex(layer);
  const overlayId = useOverlayStack(isOpen, depth);
  const reduceMotion = usePrefersReducedMotion();
  const [headerTitleId, setHeaderTitleId] = useState<string | null>(null);

  /**
   * Whether the fixed overlay container is in the DOM.
   *
   * It has to be a separate flag from `isOpen`, and the reason is the trap this
   * primitive fell into once already: AnimatePresence holds on to the ELEMENT it
   * last rendered, so a node that is exiting never re-renders with the new
   * props. Anything driven from `isOpen` inside the conditional child (an `exit`
   * variant's `pointerEvents`, a ternary on the style) is therefore frozen at
   * its open-state value for the whole exit. The container lives OUTSIDE that
   * conditional so React keeps updating it, and it leaves on whichever comes
   * first: the exit completing, or the watchdog.
   */
  const [containerPresent, setContainerPresent] = useState(isOpen);
  /**
   * Rendered on `isOpen` OR the lingering flag, never on the flag alone.
   *
   * The flag is set from an effect, so gating on it alone costs a commit: the
   * open render would carry no dialog, `dialogRef` would still be null when the
   * focus trap runs, and opening a modal would leave focus on the button behind
   * it. `isOpen` puts the container up in the same commit; the flag only ever
   * extends its life through the exit.
   */
  const showContainer = isOpen || containerPresent;
  useEffect(() => {
    if (isOpen) {
      setContainerPresent(true);
      return undefined;
    }
    // Nothing mounted means nothing to reap, so a closed modal (most of them,
    // most of the time) schedules no timer at all.
    if (!containerPresent) return undefined;
    const timer = window.setTimeout(() => setContainerPresent(false), EXIT_WATCHDOG_MS);
    return () => window.clearTimeout(timer);
  }, [isOpen, containerPresent]);

  useScrollLock(isOpen);
  useEscapeToClose(isOpen, overlayId, onClose, !preventEscClose);
  useFocusTrap(isOpen, dialogRef, initialFocusRef);

  const registerTitle = useCallback((id: string | null) => setHeaderTitleId(id), []);

  const handleBackdropClick = useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (preventBackdropClose) return;
      // Only a click on the backdrop itself dismisses. Anything that bubbled
      // out of the card is a click inside the dialog.
      if (event.target !== event.currentTarget) return;
      onClose();
    },
    [preventBackdropClose, onClose],
  );

  const anim = useMemo(
    () =>
      reduceMotion
        ? {
            backdrop: { animate: { opacity: 1 }, exit: { opacity: 1 } },
            card: { animate: { opacity: 1 }, exit: { opacity: 1 } },
            transition: { duration: 0 },
          }
        : {
            backdrop: {
              initial: { opacity: 0 },
              animate: { opacity: 1 },
              exit: { opacity: 0 },
            },
            card: {
              initial: { scale: 0.94, opacity: 0, y: 24 },
              animate: { scale: 1, opacity: 1, y: 0 },
              exit: { scale: 0.94, opacity: 0, y: 24 },
            },
            transition: { type: 'spring' as const, damping: 28, stiffness: 300 },
          },
    [reduceMotion],
  );

  if (typeof document === 'undefined') return null;

  const palette = VARIANTS[variant];
  const labelledBy = ariaLabelledBy ?? (ariaLabel ? undefined : (headerTitleId ?? undefined));

  return createPortal(
    <ModalDepthContext.Provider value={depth + 1}>
      <ModalTitleContext.Provider value={registerTitle}>
        {showContainer && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: resolvedZIndex,
              // The whole guarantee, in one line: a closing overlay is
              // click-through from the first frame of the exit, so a stalled or
              // slow animation costs a fade and never the page.
              pointerEvents: isOpen ? 'auto' : 'none',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: gutterFor(size),
            }}
          >
            <AnimatePresence onExitComplete={() => setContainerPresent(false)}>
              {isOpen && (
                <motion.div
                  key="ml-modal-backdrop"
                  data-testid="modal-backdrop"
                  {...anim.backdrop}
                  transition={{ duration: reduceMotion ? 0 : 0.18 }}
                  onClick={handleBackdropClick}
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: palette.backdrop,
                    backdropFilter: 'blur(10px)',
                    WebkitBackdropFilter: 'blur(10px)',
                    cursor: preventBackdropClose ? 'default' : 'pointer',
                  }}
                />
              )}
              {isOpen && (
                <motion.div
                  key="ml-modal-card"
                  ref={dialogRef}
                  role="dialog"
                  aria-modal="true"
                  aria-label={ariaLabel}
                  aria-labelledby={labelledBy}
                  tabIndex={-1}
                  className={className}
                  {...anim.card}
                  transition={anim.transition}
                  // Belt and braces: a click inside the card never reaches an
                  // ancestor that might still be a closing backdrop.
                  onClick={(event) => event.stopPropagation()}
                  style={{
                    position: 'relative',
                    width: '100%',
                    maxWidth: SIZE_MAX_WIDTH[size],
                    maxHeight: 'min(90vh, 960px)',
                    display: 'flex',
                    flexDirection: 'column',
                    background: palette.background,
                    color: palette.color,
                    border: palette.border,
                    borderRadius: '20px',
                    boxShadow: '0 25px 60px -15px rgba(0,0,0,0.55)',
                    minHeight: 0,
                    overflowX: 'hidden',
                    overflowY: 'auto',
                    outline: 'none',
                  }}
                >
                  {children}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        )}
      </ModalTitleContext.Provider>
    </ModalDepthContext.Provider>,
    document.body,
  );
};

Modal.displayName = 'Modal';
Modal.Header = ModalHeader;
Modal.Body = ModalBody;
Modal.Footer = ModalFooter;

export default Modal;
