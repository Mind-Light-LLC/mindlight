import { describe, expect, it } from 'vitest';
import {
  PHIL_NEAR_BOTTOM_THRESHOLD_PX,
  PHIL_SCROLL_TOP_GAP_PX,
  computeAnchorScrollTop,
  computeTrailingSpacerHeight,
  countUserMessages,
  isNearBottom,
} from './philChatScrollAnchor';

/**
 * Fabricate a scroll container + a user turn whose viewport rect tracks the
 * current scrollTop (as a real element's does), so the offset math is
 * scroll-position independent — exactly the invariant the helpers rely on.
 */
function makeScrollEl(opts: {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
  userContentTop?: number;
  spacerHeight?: number;
}): { el: HTMLElement; userEl: HTMLElement; spacerEl: HTMLElement } {
  const el = {
    scrollHeight: opts.scrollHeight,
    clientHeight: opts.clientHeight,
    scrollTop: opts.scrollTop,
    getBoundingClientRect: () => ({ top: 0 }) as DOMRect,
  } as unknown as HTMLElement;

  const userEl = {
    getBoundingClientRect: () => ({ top: (opts.userContentTop ?? 0) - el.scrollTop }) as DOMRect,
  } as unknown as HTMLElement;

  const spacerEl = {
    offsetHeight: opts.spacerHeight ?? 0,
    style: { minHeight: `${opts.spacerHeight ?? 0}px` },
  } as unknown as HTMLElement;

  return { el, userEl, spacerEl };
}

describe('philChatScrollAnchor', () => {
  it('counts only user turns', () => {
    expect(
      countUserMessages([
        { role: 'assistant' },
        { role: 'user' },
        { role: 'assistant' },
        { role: 'user' },
      ]),
    ).toBe(2);
    expect(countUserMessages([])).toBe(0);
  });

  it('flags near-bottom only within the threshold', () => {
    // distance = scrollHeight - scrollTop - clientHeight
    const near = makeScrollEl({ scrollHeight: 1000, clientHeight: 400, scrollTop: 590 }).el; // 10px
    const far = makeScrollEl({ scrollHeight: 1000, clientHeight: 400, scrollTop: 200 }).el; // 400px
    expect(isNearBottom(near)).toBe(true);
    expect(isNearBottom(far)).toBe(false);
    // exactly on the boundary counts as near
    const boundary = makeScrollEl({
      scrollHeight: 1000,
      clientHeight: 400,
      scrollTop: 600 - PHIL_NEAR_BOTTOM_THRESHOLD_PX,
    }).el;
    expect(isNearBottom(boundary)).toBe(true);
  });

  it('anchors the user bubble to the top gap regardless of current scroll', () => {
    // Scrolled to the bottom (as after a conversation load) — the anchor target
    // must still resolve to the user bubble's content top minus the gap.
    const { el, userEl } = makeScrollEl({
      scrollHeight: 700,
      clientHeight: 600,
      scrollTop: 700,
      userContentTop: 620,
    });
    expect(computeAnchorScrollTop(el, userEl)).toBe(620 - PHIL_SCROLL_TOP_GAP_PX);
  });

  it('sizes the spacer so a short answer can still reach the top', () => {
    // Short thread: user bubble near the end, small tail -> large spacer.
    const { el, userEl, spacerEl } = makeScrollEl({
      scrollHeight: 700,
      clientHeight: 600,
      scrollTop: 0,
      userContentTop: 620,
      spacerHeight: 0,
    });
    // tail = contentHeight(700) - userTop(620) = 80; room = 600 - 32 - 80 = 488
    expect(computeTrailingSpacerHeight(el, userEl, spacerEl)).toBe(488);
  });

  it('needs no spacer when the answer already overflows the viewport', () => {
    // Long answer: tail exceeds the viewport -> clamp to 0.
    const { el, userEl, spacerEl } = makeScrollEl({
      scrollHeight: 4000,
      clientHeight: 600,
      scrollTop: 0,
      userContentTop: 100,
      spacerHeight: 0,
    });
    // tail = 4000 - 100 = 3900; room = 600 - 32 - 3900 < 0 -> 0
    expect(computeTrailingSpacerHeight(el, userEl, spacerEl)).toBe(0);
  });

  it('excludes its own current height from the content measurement', () => {
    // Same geometry as the short-answer case but the spacer already occupies
    // 488px of scrollHeight; the result must be stable (idempotent).
    const { el, userEl, spacerEl } = makeScrollEl({
      scrollHeight: 700 + 488,
      clientHeight: 600,
      scrollTop: 0,
      userContentTop: 620,
      spacerHeight: 488,
    });
    expect(computeTrailingSpacerHeight(el, userEl, spacerEl)).toBe(488);
  });
});
