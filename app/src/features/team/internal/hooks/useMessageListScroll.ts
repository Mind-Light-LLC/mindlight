import { useCallback, useLayoutEffect, useRef, useState } from 'react';

const AT_BOTTOM_THRESHOLD_PX = 80;
const LOAD_OLDER_THRESHOLD_PX = 60;
/** Animate short hops; land long jumps instantly so they never feel stuck. */
const SMOOTH_SCROLL_MAX_PX = 1500;

type ScrollMessage = { id?: unknown; user_id?: unknown };

type UseMessageListScrollArgs = {
  messages: Array<Record<string, unknown>>;
  channelId?: string | null;
  userId?: string;
  hasMoreOlder?: boolean;
  loadingOlder?: boolean;
  onLoadOlder?: () => Promise<void> | void;
};

/**
 * Scroll orchestration for the chat message list:
 * - pins to the newest message on channel open / reload,
 * - follows the bottom only while the user is already there,
 * - anchors the viewport when an older page is prepended,
 * - counts messages that arrive while scrolled up (jump button + NEW divider),
 * - auto-loads the previous page when the user reaches the top.
 */
function useMessageListScroll({
  messages,
  channelId,
  userId,
  hasMoreOlder = false,
  loadingOlder = false,
  onLoadOlder,
}: UseMessageListScrollArgs) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);
  const [newCount, setNewCount] = useState(0);
  const [firstNewMessageId, setFirstNewMessageId] = useState<string | null>(null);

  const isAtBottomRef = useRef(true);
  const loadOlderInFlightRef = useRef(false);
  const anchorRef = useRef<{ scrollHeight: number; scrollTop: number } | null>(null);
  const prevRef = useRef<{
    channelId?: string | null;
    firstId?: unknown;
    lastId?: unknown;
    length: number;
  }>({ length: 0 });

  const clearNewMarkers = useCallback(() => {
    setNewCount(0);
    setFirstNewMessageId(null);
  }, []);

  const scrollToBottom = useCallback(
    (behavior: ScrollBehavior = 'auto') => {
      const el = containerRef.current;
      if (!el) return;
      const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
      const effective =
        behavior === 'smooth' && distance > SMOOTH_SCROLL_MAX_PX ? 'auto' : behavior;
      el.scrollTo({ top: el.scrollHeight, behavior: effective });
      isAtBottomRef.current = true;
      setIsAtBottom(true);
      clearNewMarkers();
    },
    [clearNewMarkers],
  );

  const requestLoadOlder = useCallback(() => {
    if (!onLoadOlder || !hasMoreOlder || loadingOlder || loadOlderInFlightRef.current) return;
    const el = containerRef.current;
    loadOlderInFlightRef.current = true;
    if (el) anchorRef.current = { scrollHeight: el.scrollHeight, scrollTop: el.scrollTop };
    void Promise.resolve(onLoadOlder()).finally(() => {
      loadOlderInFlightRef.current = false;
    });
  }, [onLoadOlder, hasMoreOlder, loadingOlder]);

  const handleScroll = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;
    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom < AT_BOTTOM_THRESHOLD_PX;
    isAtBottomRef.current = atBottom;
    setIsAtBottom(atBottom);
    if (atBottom) clearNewMarkers();
    if (el.scrollTop < LOAD_OLDER_THRESHOLD_PX) requestLoadOlder();
  }, [clearNewMarkers, requestLoadOlder]);

  useLayoutEffect(() => {
    const el = containerRef.current;
    const first = messages[0] as ScrollMessage | undefined;
    const last = messages[messages.length - 1] as ScrollMessage | undefined;
    const prev = prevRef.current;
    prevRef.current = { channelId, firstId: first?.id, lastId: last?.id, length: messages.length };
    if (!el || messages.length === 0) return;

    const channelChanged = prev.channelId !== channelId;
    const firstChanged = first?.id !== prev.firstId;
    const lastChanged = last?.id !== prev.lastId;

    if (
      channelChanged ||
      prev.length === 0 ||
      (firstChanged && lastChanged && !anchorRef.current)
    ) {
      // Fresh page for this channel: open pinned to the newest message.
      anchorRef.current = null;
      el.scrollTop = el.scrollHeight;
      isAtBottomRef.current = true;
      setIsAtBottom(true);
      clearNewMarkers();
      return;
    }

    if (anchorRef.current && firstChanged) {
      // Older page prepended: keep the viewport where the user was.
      el.scrollTop =
        anchorRef.current.scrollTop + (el.scrollHeight - anchorRef.current.scrollHeight);
      anchorRef.current = null;
      return;
    }

    if (lastChanged && messages.length >= prev.length) {
      const isOwnSend = typeof last?.user_id === 'string' && last.user_id === userId;
      if (isOwnSend || isAtBottomRef.current) {
        el.scrollTop = el.scrollHeight;
        clearNewMarkers();
        return;
      }
      // Scrolled up: leave the viewport alone, surface the arrivals instead.
      const appendedCount = Math.max(1, messages.length - prev.length);
      const firstAppended = messages[Math.max(0, messages.length - appendedCount)] as
        ScrollMessage | undefined;
      setNewCount((count) => count + appendedCount);
      setFirstNewMessageId(
        (current) => current ?? (typeof firstAppended?.id === 'string' ? firstAppended.id : null),
      );
    }
  }, [messages, channelId, userId, clearNewMarkers]);

  return {
    containerRef,
    handleScroll,
    isAtBottom,
    newCount,
    firstNewMessageId,
    scrollToBottom,
    requestLoadOlder,
  };
}

export default useMessageListScroll;
