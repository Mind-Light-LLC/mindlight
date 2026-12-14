/**
 * The dismissal contract, as hooks.
 *
 * `Modal` composes these so that adopting the primitive gives you escape,
 * focus trap, focus restore, layering and a leak-free scroll lock by
 * construction rather than by convention.
 */

import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  acquireScrollLock,
  focusableWithin,
  isTopOverlay,
  popOverlay,
  pushOverlay,
  releaseScrollLock,
  resolveLayerZIndex,
  type ModalLayer,
} from './overlayRuntime';

/**
 * How many `Modal`s deep we are in the React tree. Portalling moves the DOM
 * node to `document.body`, but React context still flows, so a dialog raised
 * from inside another dialog can layer itself above its parent automatically.
 */
export const ModalDepthContext = createContext(0);

export function useModalDepth(): number {
  return useContext(ModalDepthContext);
}

/** Registers this overlay in the global stack for as long as it is open. */
export function useOverlayStack(isOpen: boolean, depth: number): string {
  const id = useId();
  useEffect(() => {
    if (!isOpen) return undefined;
    pushOverlay(id, depth);
    return () => popOverlay(id);
  }, [isOpen, id, depth]);
  return id;
}

/** Body scroll lock that survives nesting and out-of-order teardown. */
export function useScrollLock(locked: boolean): void {
  useLayoutEffect(() => {
    if (!locked) return undefined;
    acquireScrollLock();
    return releaseScrollLock;
  }, [locked]);
}

/**
 * Escape closes the TOPMOST overlay only.
 *
 * `stopPropagation` shields any not-yet-migrated ancestor that still listens
 * for Escape on `window`: a document-level bubble handler runs before the
 * window one, so a legacy parent cannot close underneath us.
 */
export function useEscapeToClose(
  isOpen: boolean,
  overlayId: string,
  onClose: () => void,
  enabled: boolean,
): void {
  useEffect(() => {
    if (!isOpen || !enabled) return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (!isTopOverlay(overlayId)) return;
      event.stopPropagation();
      onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [isOpen, overlayId, onClose, enabled]);
}

/**
 * Keeps Tab inside the dialog while it is open and returns focus to whatever
 * had it when the dialog closes.
 */
export function useFocusTrap(
  isOpen: boolean,
  dialogRef: React.RefObject<HTMLElement>,
  initialFocusRef?: React.RefObject<HTMLElement>,
): void {
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    restoreRef.current = document.activeElement as HTMLElement | null;
    const target = initialFocusRef?.current ?? dialogRef.current;
    target?.focus?.();
    return () => {
      const restore = restoreRef.current;
      restoreRef.current = null;
      if (restore && document.contains(restore)) restore.focus?.();
    };
    // dialogRef / initialFocusRef are stable refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handler = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return;
      const root = dialogRef.current;
      if (!root) return;
      const items = focusableWithin(root);
      if (items.length === 0) {
        event.preventDefault();
        root.focus?.();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (!root.contains(active)) {
        event.preventDefault();
        first.focus();
        return;
      }
      if (event.shiftKey && active === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);
}

/** The z-index this overlay paints at, given its rung and its nesting depth. */
export function useModalZIndex(layer: ModalLayer): number {
  return resolveLayerZIndex(layer, useModalDepth());
}

/**
 * `prefers-reduced-motion`, read straight from `matchMedia`.
 *
 * Deliberately NOT framer-motion's `useReducedMotion`: fourteen test files
 * mock `framer-motion` with a hand-written stub, and depending on one more of
 * its exports breaks every one of them. Reading the media query costs nothing
 * and keeps the primitive testable everywhere.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(query.matches);
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches);
    query.addEventListener?.('change', onChange);
    return () => query.removeEventListener?.('change', onChange);
  }, []);

  return reduced;
}
