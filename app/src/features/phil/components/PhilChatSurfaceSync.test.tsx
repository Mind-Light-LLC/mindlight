import React from 'react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render } from '@testing-library/react';
import type { PhilMessage } from '../types';

// ─── Controllable context + reduced-motion mocks ───────────────────────────
let mockMessages: PhilMessage[] = [];
const mockIsTyping = false;
const mockThinking = { isActive: false };

vi.mock('../contexts/PhilStateContext', () => ({
  usePhilMessages: () => mockMessages,
  usePhilIsTyping: () => mockIsTyping,
  usePhilThinkingState: () => mockThinking,
  usePhilInput: () => '',
  usePhilIsQueueProcessing: () => false,
  usePhilQueueLength: () => 0,
  usePhilStreamingIdxSetter: () => () => {},
}));

vi.mock('framer-motion', () => ({ useReducedMotion: () => false }));

import { PhilScrollToBottomSync } from './PhilChatSurfaceSync';

// jsdom has no ResizeObserver; the controller guards for it, but define a no-op
// so the observer branch is exercised safely.
class NoopResizeObserver {
  observe() {}
  disconnect() {}
}
(globalThis as unknown as { ResizeObserver: typeof NoopResizeObserver }).ResizeObserver =
  NoopResizeObserver;

interface FakeScroll {
  el: HTMLDivElement;
  scrollTopWrites: number[];
  scrollToCalls: Array<{ top?: number }>;
  fireScroll: () => void;
  setScrollTop: (v: number) => void;
}

/**
 * A scroll container whose user-turn rect tracks scrollTop (like a real DOM
 * element), with spies for scrollTo and every scrollTop write.
 */
function makeFakeScroll(opts: {
  scrollHeight: number;
  clientHeight: number;
  scrollTop: number;
  userContentTop: number;
}): FakeScroll {
  const scrollTopWrites: number[] = [];
  const scrollToCalls: Array<{ top?: number }> = [];
  const listeners: Record<string, Array<() => void>> = {};
  let scrollTop = opts.scrollTop;

  const spacer = { offsetHeight: 0, style: { minHeight: '0px' } } as unknown as HTMLElement;
  const userEl = {
    getBoundingClientRect: () => ({ top: opts.userContentTop - scrollTop }) as DOMRect,
  } as unknown as HTMLElement;

  const el = {
    scrollHeight: opts.scrollHeight,
    clientHeight: opts.clientHeight,
    get scrollTop() {
      return scrollTop;
    },
    set scrollTop(v: number) {
      scrollTop = v;
      scrollTopWrites.push(v);
    },
    getBoundingClientRect: () => ({ top: 0 }) as DOMRect,
    scrollTo: (arg: { top?: number }) => {
      scrollToCalls.push(arg);
      if (typeof arg?.top === 'number') scrollTop = arg.top;
    },
    addEventListener: (type: string, cb: () => void) => {
      (listeners[type] ||= []).push(cb);
    },
    removeEventListener: () => {},
    querySelector: () => spacer,
    querySelectorAll: () => [userEl],
  } as unknown as HTMLDivElement;

  return {
    el,
    scrollTopWrites,
    scrollToCalls,
    fireScroll: () => (listeners.scroll ?? []).forEach((cb) => cb()),
    setScrollTop: (v: number) => {
      scrollTop = v;
    },
  };
}

const greeting: PhilMessage = { role: 'assistant', content: 'Hi, how can I help?' };
const userTurn: PhilMessage = { role: 'user', content: 'How are donations trending?' };

describe('PhilScrollToBottomSync', () => {
  beforeEach(() => {
    mockMessages = [];
  });

  it('anchors a NEW user turn toward the top instead of the bottom', () => {
    const fake = makeFakeScroll({
      scrollHeight: 700,
      clientHeight: 600,
      scrollTop: 0,
      userContentTop: 620,
    });
    const ref = { current: fake.el };

    // Render 1: a loaded thread (baseline; treated as a conversation load).
    mockMessages = [greeting];
    const { rerender } = render(<PhilScrollToBottomSync scrollRef={ref} />);

    fake.scrollToCalls.length = 0;
    fake.scrollTopWrites.length = 0;

    // Render 2: the user sends -> a new user turn appended to the SAME thread.
    mockMessages = [greeting, userTurn];
    rerender(<PhilScrollToBottomSync scrollRef={ref} />);

    // The controller anchored via scrollTo, targeting the bubble top minus the
    // 32px header clearance gap (588), NOT the bottom of the content (700).
    expect(fake.scrollToCalls).toHaveLength(1);
    expect(fake.scrollToCalls[0].top).toBe(588);
    expect(fake.scrollToCalls[0].top).not.toBe(fake.el.scrollHeight);
  });

  it('does NOT force to the bottom during streaming when the reader scrolled up', () => {
    const fake = makeFakeScroll({
      scrollHeight: 2000,
      clientHeight: 600,
      scrollTop: 0,
      userContentTop: 400,
    });
    const ref = { current: fake.el };

    // Render 1: baseline loaded thread.
    mockMessages = [greeting, userTurn];
    const { rerender } = render(<PhilScrollToBottomSync scrollRef={ref} />);

    // The reader scrolls up to read; the scroll listener records "not near bottom".
    fake.setScrollTop(0);
    fake.fireScroll();

    fake.scrollToCalls.length = 0;
    fake.scrollTopWrites.length = 0;

    // Render 2: a streaming assistant append (same user-turn count) lands.
    mockMessages = [greeting, userTurn, { role: 'assistant', content: 'Working…' }];
    rerender(<PhilScrollToBottomSync scrollRef={ref} />);

    // The reader's position is left alone: no scrollTo, no scrollTop write.
    expect(fake.scrollToCalls).toHaveLength(0);
    expect(fake.scrollTopWrites).toHaveLength(0);
    expect(fake.el.scrollTop).toBe(0);
  });

  it('sticks to the bottom during streaming when the reader is already near it', () => {
    const fake = makeFakeScroll({
      scrollHeight: 2000,
      clientHeight: 600,
      scrollTop: 1400, // distance from bottom = 0 -> near bottom
      userContentTop: 400,
    });
    const ref = { current: fake.el };

    mockMessages = [greeting, userTurn];
    const { rerender } = render(<PhilScrollToBottomSync scrollRef={ref} />);

    // Reader is at the bottom; the scroll listener records "near bottom".
    fake.setScrollTop(1400); // distance from bottom = 0
    fake.fireScroll();

    fake.scrollToCalls.length = 0;
    fake.scrollTopWrites.length = 0;

    mockMessages = [greeting, userTurn, { role: 'assistant', content: 'Working…' }];
    rerender(<PhilScrollToBottomSync scrollRef={ref} />);

    // Followed along: pinned to the bottom (scrollTop set to scrollHeight).
    expect(fake.scrollTopWrites.at(-1)).toBe(fake.el.scrollHeight);
  });
});
