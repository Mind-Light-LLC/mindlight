import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import { useReducedMotion } from 'framer-motion';
import type { PhilMessage } from '../types';
import {
  countUserMessages,
  computeAnchorScrollTop,
  computeTrailingSpacerHeight,
  getLastUserTurnEl,
  getScrollSpacerEl,
  isNearBottom,
} from './phil-chat-messages/philChatScrollAnchor';
import {
  usePhilInput,
  usePhilIsQueueProcessing,
  usePhilIsTyping,
  usePhilMessages,
  usePhilQueueLength,
  usePhilStreamingIdxSetter,
  usePhilThinkingState,
} from '../contexts/PhilStateContext';

/** Keeps a ref in sync without forcing parents to subscribe to the messages context. */
export function PhilMessagesRefBinder({
  messagesRef,
}: {
  messagesRef: MutableRefObject<PhilMessage[]>;
}) {
  const messages = usePhilMessages();
  messagesRef.current = messages;
  return null;
}

/** Derives streaming assistant index when a new assistant bubble is appended. */
export function PhilStreamingIndexSync() {
  const messages = usePhilMessages();
  const setStreamingIdx = usePhilStreamingIdxSetter();
  const prevMsgCount = useRef(0);
  const prevLastStreamingJobId = useRef<string | null>(null);

  useEffect(() => {
    const lastMsg = messages[messages.length - 1];
    const currentStreamingJobId =
      typeof lastMsg?.streamingJobId === 'string' && lastMsg.streamingJobId
        ? lastMsg.streamingJobId
        : null;
    const finalizedStreamingRowInPlace =
      messages.length > 0 &&
      messages.length === prevMsgCount.current &&
      prevLastStreamingJobId.current !== null &&
      currentStreamingJobId === null;

    if (messages.length > prevMsgCount.current || finalizedStreamingRowInPlace) {
      if (
        lastMsg?.role === 'assistant' &&
        !lastMsg.type &&
        lastMsg.shouldType === true &&
        messages.some((m) => m.role === 'user')
      ) {
        setStreamingIdx(messages.length - 1);
      }
    }
    prevMsgCount.current = messages.length;
    prevLastStreamingJobId.current = currentStreamingJobId;
  }, [messages, setStreamingIdx]);

  return null;
}

/**
 * Resize the trailing spacer so the last user turn can always be scrolled to the
 * top; returns the new spacer height (0 when no user turn is present).
 */
function syncTrailingSpacer(el: HTMLElement): number {
  const spacer = getScrollSpacerEl(el);
  if (!spacer) return 0;
  const userEl = getLastUserTurnEl(el);
  const next = userEl ? computeTrailingSpacerHeight(el, userEl, spacer) : 0;
  if (spacer.offsetHeight !== next) {
    spacer.style.minHeight = `${next}px`;
  }
  return next;
}

/**
 * Scroll behaviour for the chat transcript. A NEW user turn anchors that user
 * bubble to the TOP of the viewport (Claude / ChatGPT style) so the streaming
 * answer and its thinking stream fill downward and the reader starts at the
 * beginning. During streaming we stick to the bottom ONLY when the reader is
 * already near it — if they scrolled up to read, their position is left alone.
 * A plain assistant append never jumps the reading position. Honors
 * `prefers-reduced-motion` (instant jump instead of smooth).
 */
export function PhilScrollToBottomSync({
  scrollRef,
}: {
  scrollRef: MutableRefObject<HTMLDivElement | null>;
}) {
  const messages = usePhilMessages();
  const isTyping = usePhilIsTyping();
  const thinking = usePhilThinkingState();
  const reduceMotion = useReducedMotion();

  const prevUserCountRef = useRef(0);
  const prevFirstMsgRef = useRef<PhilMessage | null>(null);
  const atBottomRef = useRef(true);

  // Continuously track whether the reader is near the bottom. New content added
  // below the fold does not fire a scroll event, so this ref reflects the
  // reader's last deliberate position when the anchoring effect runs.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onScroll = () => {
      atBottomRef.current = isNearBottom(el);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    return () => el.removeEventListener('scroll', onScroll);
  }, [scrollRef]);

  // Re-size the spacer when the viewport (or the transcript) resizes so the last
  // user turn can always reach the top.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return undefined;
    const onResize = () => syncTrailingSpacer(el);
    window.addEventListener('resize', onResize);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    observer?.observe(el);
    return () => {
      window.removeEventListener('resize', onResize);
      observer?.disconnect();
    };
  }, [scrollRef]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const userCount = countUserMessages(messages);
    const firstMsg = (messages[0] as PhilMessage | undefined) ?? null;
    const lastMsg = (messages[messages.length - 1] as PhilMessage | undefined) ?? null;
    // The head element changing (to a different object) means the thread was
    // swapped in wholesale — a conversation load / switch, not an append.
    const headChanged = prevFirstMsgRef.current !== null && firstMsg !== prevFirstMsgRef.current;
    const userTurnAdded = userCount > prevUserCountRef.current;
    prevUserCountRef.current = userCount;
    prevFirstMsgRef.current = firstMsg;

    syncTrailingSpacer(el);

    const behavior: ScrollBehavior = reduceMotion ? 'auto' : 'smooth';

    // A fresh user send always ADDS a user turn and leaves that user row at the
    // tail. A conversation load/switch brings history that ends on an assistant
    // row (or changes the head), so it reveals the bottom instead of anchoring.
    const isNewUserTurn = userTurnAdded && lastMsg?.role === 'user' && !headChanged;

    if (isNewUserTurn) {
      const userEl = getLastUserTurnEl(el);
      if (userEl) {
        el.scrollTo({ top: computeAnchorScrollTop(el, userEl), behavior });
      }
      // The reader is now at the top of the new turn, not following the bottom.
      atBottomRef.current = false;
      return;
    }

    if (headChanged) {
      // Switched to another thread: show its most recent content at the bottom.
      el.scrollTop = el.scrollHeight;
      atBottomRef.current = true;
      return;
    }

    // Streaming delta or plain assistant append: only keep pinned to the bottom
    // when the reader was already there; never yank a scrolled-up reader down.
    if (atBottomRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [messages, isTyping, thinking.isActive, scrollRef, reduceMotion]);

  return null;
}

export function PhilWorkingConversationSync({
  activeConversationId,
  setPhilWorkingConversationId,
}: {
  activeConversationId: string | null;
  setPhilWorkingConversationId: (id: string | null) => void;
}) {
  const isTyping = usePhilIsTyping();
  const thinking = usePhilThinkingState();
  const isProcessing = usePhilIsQueueProcessing();
  const queueLength = usePhilQueueLength();

  useEffect(() => {
    const busy = Boolean(
      activeConversationId && (isTyping || thinking.isActive || isProcessing || queueLength > 0),
    );
    setPhilWorkingConversationId(busy ? activeConversationId : null);
    return () => setPhilWorkingConversationId(null);
  }, [
    activeConversationId,
    isTyping,
    thinking.isActive,
    isProcessing,
    queueLength,
    setPhilWorkingConversationId,
  ]);

  return null;
}

export function PhilTextareaAutosizeSync({
  textareaRef,
}: {
  textareaRef: MutableRefObject<HTMLTextAreaElement | null>;
}) {
  const input = usePhilInput();

  useEffect(() => {
    const el = textareaRef.current;
    if (el) {
      el.style.height = 'auto';
      el.style.height = Math.min(el.scrollHeight, 160) + 'px';
    }
  }, [input, textareaRef]);

  return null;
}
