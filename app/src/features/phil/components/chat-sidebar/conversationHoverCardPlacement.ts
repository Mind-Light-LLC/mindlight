export const HOVER_CARD_MAX_WIDTH_PX = 300;
const SIDEBAR_EDGE = 6;
const ROW_GAP = 8;
const VIEWPORT_PAD = 8;
const UNDER_ROW_GAP = 4;

export type HoverCardPlacementInput = {
  rowRect: DOMRect;
  sidebarRect: DOMRect | null;
  cardHeightEstimate: number;
};

export type HoverCardPlacement = {
  top: number;
  left: number;
  width: number;
};

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Keeps preview inside the sidebar rail so it does not obscure other thread titles in the main column. */
export function computeConversationHoverCardPlacement({
  rowRect,
  sidebarRect,
  cardHeightEstimate,
}: HoverCardPlacementInput): HoverCardPlacement {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1200;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;

  if (!sidebarRect) {
    const width = Math.min(HOVER_CARD_MAX_WIDTH_PX, vw - 2 * VIEWPORT_PAD);
    let left = rowRect.right + ROW_GAP;
    if (left + width > vw - VIEWPORT_PAD) {
      left = Math.max(VIEWPORT_PAD, rowRect.left - width - ROW_GAP);
    }
    let top = rowRect.top;
    if (top + cardHeightEstimate > vh - VIEWPORT_PAD) {
      top = Math.max(VIEWPORT_PAD, vh - VIEWPORT_PAD - cardHeightEstimate);
    }
    return { top, left, width };
  }

  const leftRail = sidebarRect.left + SIDEBAR_EDGE;
  const rightRail = sidebarRect.right - SIDEBAR_EDGE;
  const maxInner = Math.max(120, rightRail - leftRail);
  let width = Math.min(HOVER_CARD_MAX_WIDTH_PX, maxInner);

  const tryBesideRight = rowRect.right + ROW_GAP;
  const tryBesideLeft = rowRect.left - ROW_GAP - width;
  const fitsRight = tryBesideRight + width <= rightRail + 0.5 && tryBesideRight >= leftRail - 0.5;
  const fitsLeft = tryBesideLeft >= leftRail - 0.5 && tryBesideLeft + width <= rightRail + 0.5;

  let left: number;
  let top: number;

  if (fitsRight) {
    left = clamp(tryBesideRight, leftRail, rightRail - width);
    top = rowRect.top;
  } else if (fitsLeft) {
    left = clamp(tryBesideLeft, leftRail, rightRail - width);
    top = rowRect.top;
  } else {
    /** Narrow rail — span the sidebar below the hovered row */
    width = maxInner;
    left = leftRail;
    top = rowRect.bottom + UNDER_ROW_GAP;
    if (top + cardHeightEstimate > vh - VIEWPORT_PAD) {
      const above = rowRect.top - cardHeightEstimate - UNDER_ROW_GAP;
      if (above >= VIEWPORT_PAD) top = above;
    }
  }

  if (top + cardHeightEstimate > vh - VIEWPORT_PAD) {
    top = Math.max(VIEWPORT_PAD, vh - VIEWPORT_PAD - cardHeightEstimate);
  }
  top = clamp(top, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vh - VIEWPORT_PAD - 8));

  left = clamp(left, VIEWPORT_PAD, Math.max(VIEWPORT_PAD, vw - VIEWPORT_PAD - width));

  return { top, left, width };
}
