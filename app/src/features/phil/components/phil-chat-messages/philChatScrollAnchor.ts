/**
 * Scroll-anchoring math for the Phil chat surface.
 *
 * Modern assistants (Claude / ChatGPT) anchor a NEW turn to the TOP of the
 * viewport so the answer — and its thinking stream — fill downward and the
 * reader starts at the beginning, instead of yanking to the bottom on every
 * token. These pure helpers back {@link PhilScrollToBottomSync}: they locate the
 * last user turn, size a trailing spacer so that turn can always reach the top,
 * and decide when to stick to the bottom (only when the reader is already near
 * it). Pure + DOM-read only so they are unit-testable with a mocked element.
 */

/** Comfortable gap left above the anchored user bubble so it never clips under the header. */
export const PHIL_SCROLL_TOP_GAP_PX = 32;

/**
 * If the reader is within this many px of the bottom when new content lands,
 * treat them as "following along" and keep them pinned; otherwise leave their
 * scroll position untouched so they can read from where they scrolled to.
 */
export const PHIL_NEAR_BOTTOM_THRESHOLD_PX = 80;

/** Marks the outer row of a user turn so the controller can anchor it to the top. */
export const PHIL_USER_TURN_ATTR = 'data-phil-user-turn';

/** Marks the trailing spacer the controller sizes to make top-anchoring reachable. */
export const PHIL_SCROLL_SPACER_ATTR = 'data-phil-scroll-spacer';

export interface PhilRoleMessage {
  role?: string;
}

/** Number of user turns in the thread (drives new-turn detection). */
export function countUserMessages(messages: readonly PhilRoleMessage[]): number {
  let count = 0;
  for (const message of messages) {
    if (message?.role === 'user') count += 1;
  }
  return count;
}

/** The last user turn's outer row inside the scroll container, or null. */
export function getLastUserTurnEl(scrollEl: HTMLElement): HTMLElement | null {
  const nodes = scrollEl.querySelectorAll<HTMLElement>(`[${PHIL_USER_TURN_ATTR}="true"]`);
  return nodes.length > 0 ? nodes[nodes.length - 1] : null;
}

/** The trailing spacer node inside the scroll container, or null. */
export function getScrollSpacerEl(scrollEl: HTMLElement): HTMLElement | null {
  return scrollEl.querySelector<HTMLElement>(`[${PHIL_SCROLL_SPACER_ATTR}]`);
}

/** Content-space offset (px) of an element's top within the scroll container. */
export function elementTopWithinScroll(scrollEl: HTMLElement, el: HTMLElement): number {
  return el.getBoundingClientRect().top - scrollEl.getBoundingClientRect().top + scrollEl.scrollTop;
}

/** True when the reader is within the near-bottom threshold of the content. */
export function isNearBottom(scrollEl: HTMLElement): boolean {
  const distance = scrollEl.scrollHeight - scrollEl.scrollTop - scrollEl.clientHeight;
  return distance <= PHIL_NEAR_BOTTOM_THRESHOLD_PX;
}

/**
 * Height (px) for the trailing spacer so the last user turn can always be
 * scrolled to the top of the viewport, even when the answer is short.
 *
 * The tail (from the user bubble's top to the end of the real content) already
 * fills `tail` px; the viewport needs `clientHeight - gap` px below the anchored
 * bubble, so the spacer supplies the shortfall. Long answers (tail exceeds the
 * viewport) need no spacer, so this clamps at 0. Excludes the spacer's own
 * current height from the content measurement so repeated calls are stable.
 */
export function computeTrailingSpacerHeight(
  scrollEl: HTMLElement,
  userEl: HTMLElement,
  spacerEl: HTMLElement,
): number {
  const currentSpacer = spacerEl.offsetHeight;
  const contentHeight = scrollEl.scrollHeight - currentSpacer;
  const userTop = elementTopWithinScroll(scrollEl, userEl);
  const tail = contentHeight - userTop;
  const room = scrollEl.clientHeight - PHIL_SCROLL_TOP_GAP_PX - tail;
  return room > 0 ? Math.round(room) : 0;
}

/** Target `scrollTop` that places the user bubble at the top gap. */
export function computeAnchorScrollTop(scrollEl: HTMLElement, userEl: HTMLElement): number {
  const target = elementTopWithinScroll(scrollEl, userEl) - PHIL_SCROLL_TOP_GAP_PX;
  return target > 0 ? Math.round(target) : 0;
}
