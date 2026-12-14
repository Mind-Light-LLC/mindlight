import React from 'react';
import { createPortal } from 'react-dom';
import { radius as radiusScale } from '@styles/tokens';
import type { ModalLayer } from '../modal/overlayRuntime';
import {
  ModalDepthContext,
  useEscapeToClose,
  useFocusTrap,
  useModalDepth,
  useModalZIndex,
  useOverlayStack,
  useScrollLock,
} from '../modal/useModalContract';
import glassStyles from './glass.module.css';
import styles from './glassSheet.module.css';

/**
 * Side / bottom sheet on the overlay glass tier.
 *
 * The one sheet standard for the workspace passes (the bespoke drawers such as
 * ProgramFactsDrawer and DiscoveryProfileSheet migrate to it over time).
 *
 * Composed from the Modal contract (`../modal/useModalContract`) rather than
 * its own handlers, since 2026-09-02 (cell D1.1). Until then this file carried
 * a private Escape handler and a private Tab loop, which meant a sheet raised
 * over a `Modal` closed the modal underneath it on Escape, the body kept
 * scrolling behind the scrim, and a dialog nested inside the sheet painted
 * below it. The contract gives all four by construction:
 *
 * - aria-modal dialog semantics with a required accessible name
 * - focus moves to the first control on open and returns to the opener on close
 * - Tab cycles inside the sheet
 * - Escape closes the TOPMOST overlay only; scrim click closes this one
 * - body scroll is locked, nesting-safe
 * - z-index follows the overlay stack, so a dialog raised from the sheet layers above it
 * - animates transform/opacity only; prefers-reduced-motion collapses it
 *   (motion contract in tokens.glass.ts)
 */

export type GlassSheetSide = 'right' | 'bottom';

export interface GlassSheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** Accessible name for the dialog (required: sheets have no implicit title). */
  'aria-label': string;
  side?: GlassSheetSide;
  /**
   * Stacking rung. Defaults to `modal`. A sheet that must sit above another
   * depth-0 dialog (the Phil island chat paints one step above `modal`) passes
   * `workspaceDialog`.
   */
  layer?: ModalLayer;
  className?: string;
  style?: React.CSSProperties;
  'data-testid'?: string;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), ' +
  'textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function GlassSheet({
  open,
  onClose,
  children,
  'aria-label': ariaLabel,
  side = 'right',
  layer = 'modal',
  className,
  style,
  'data-testid': testId,
}: GlassSheetProps): JSX.Element | null {
  const panelRef = React.useRef<HTMLDivElement>(null);
  // The contract focuses the dialog root unless told otherwise; a sheet's
  // first control is the better landing, so resolve it before the trap's
  // effect runs (layout effects run first) and hand it over as the initial
  // focus target. Falls back to the panel when the sheet has no controls.
  const firstControlRef = React.useRef<HTMLElement | null>(null);
  React.useLayoutEffect(() => {
    if (!open) return;
    firstControlRef.current = panelRef.current?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
  }, [open]);

  const depth = useModalDepth();
  const resolvedZIndex = useModalZIndex(layer);
  const overlayId = useOverlayStack(open, depth);
  useScrollLock(open);
  useEscapeToClose(open, overlayId, onClose, true);
  useFocusTrap(open, panelRef, firstControlRef);

  if (!open) return null;

  const sheet = (
    <ModalDepthContext.Provider value={depth + 1}>
      <div className={styles.root} style={{ zIndex: resolvedZIndex }} data-testid={testId}>
        <div
          className={styles.scrim}
          onClick={onClose}
          data-testid="glass-sheet-scrim"
          aria-hidden
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          tabIndex={-1}
          className={[glassStyles.overlay, styles.panel, styles[side], className]
            .filter(Boolean)
            .join(' ')}
          style={{
            borderRadius: radiusScale['3xl'],
            ...(side === 'right'
              ? { borderTopRightRadius: 0, borderBottomRightRadius: 0 }
              : { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 }),
            ...style,
          }}
          data-glass-tier="overlay"
          data-glass-sheet-side={side}
        >
          <div className={glassStyles.overlayContent}>{children}</div>
        </div>
      </div>
    </ModalDepthContext.Provider>
  );

  return createPortal(sheet, document.body);
}
