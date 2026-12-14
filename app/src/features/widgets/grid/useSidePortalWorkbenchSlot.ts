/**
 * Detects `#ml-side-portal-card-workbench-slot`, coordinates opening the Side Portal card tab
 * and tab-close events, and holds `expandedModal` when popping wide tables into `Modal`.
 */
import { useEffect, useRef, useState } from 'react';
import type { CardPage } from './gridTypes';

export const SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID = 'ml-side-portal-card-workbench-slot';
export const OPEN_SIDE_PORTAL_EVENT = 'ml-open-side-portal';
export const SIDE_PORTAL_CARD_CLOSED_EVENT = 'ml-side-portal-card-closed';

export interface SidePortalWorkbenchSlotOptions {
  readonly open: boolean;
  readonly cardKey: string | null;
  readonly page: CardPage | null;
  readonly effectiveTitle: string;
  readonly onClose: () => void;
}

const findSlot = () =>
  typeof document === 'undefined'
    ? null
    : document.getElementById(SIDE_PORTAL_CARD_WORKBENCH_SLOT_ID);

export function useSidePortalWorkbenchSlot(options: SidePortalWorkbenchSlotOptions) {
  const { open, cardKey, page, effectiveTitle, onClose } = options;
  const [expanded, setExpandedModal] = useState(false);
  const [, setTick] = useState(0);
  const lastSlot = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!cardKey || !open) setExpandedModal(false);
  }, [cardKey, open]);

  const slotEl = open ? findSlot() : null;
  lastSlot.current = slotEl;
  const expandedModal = open && cardKey !== null ? expanded : false;

  useEffect(() => {
    if (!open || typeof document === 'undefined' || typeof MutationObserver === 'undefined')
      return undefined;
    const check = () => {
      const next = findSlot();
      if (next !== lastSlot.current) {
        lastSlot.current = next;
        setTick((v) => v + 1);
      }
    };
    check();
    const obs = new MutationObserver(check);
    obs.observe(document.body, { childList: true, subtree: true });
    return () => obs.disconnect();
  }, [open]);

  useEffect(() => {
    if (!open || !cardKey || !page || !slotEl || expandedModal || typeof window === 'undefined')
      return;
    window.dispatchEvent(
      new CustomEvent(OPEN_SIDE_PORTAL_EVENT, {
        detail: {
          action: 'open',
          tab: 'card_workbench',
          cardWorkbench: { key: cardKey, title: effectiveTitle, page },
        },
      }),
    );
  }, [open, cardKey, page, effectiveTitle, slotEl, expandedModal]);

  useEffect(() => {
    if (!open || !cardKey || typeof window === 'undefined') return undefined;
    const onClosed = (e: Event) => {
      const k =
        e instanceof CustomEvent && e.detail && typeof e.detail === 'object'
          ? (e.detail as { key?: unknown }).key
          : undefined;
      if (typeof k === 'string' && k !== cardKey) return;
      onCloseRef.current();
    };
    window.addEventListener(SIDE_PORTAL_CARD_CLOSED_EVENT, onClosed);
    return () => window.removeEventListener(SIDE_PORTAL_CARD_CLOSED_EVENT, onClosed);
  }, [open, cardKey]);

  return { slotEl, expandedModal, setExpandedModal };
}
