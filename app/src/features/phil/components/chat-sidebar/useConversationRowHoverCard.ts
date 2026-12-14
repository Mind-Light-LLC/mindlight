import { useCallback, useEffect, useRef, useState } from 'react';

type UseConversationRowHoverCardOptions = {
  /** When true, hover card is dismissed and opening is suppressed (e.g. inline rename). */
  closeTriggers: boolean;
};

export function useConversationRowHoverCard({ closeTriggers }: UseConversationRowHoverCardOptions) {
  const [hoverCardOpen, setHoverCardOpen] = useState(false);
  const hoverShowTimerRef = useRef<number | null>(null);
  const hoverHideTimerRef = useRef<number | null>(null);

  const disarmHoverHide = useCallback(() => {
    if (hoverHideTimerRef.current != null) window.clearTimeout(hoverHideTimerRef.current);
    hoverHideTimerRef.current = null;
  }, []);

  const disarmHoverShow = useCallback(() => {
    if (hoverShowTimerRef.current != null) window.clearTimeout(hoverShowTimerRef.current);
    hoverShowTimerRef.current = null;
  }, []);

  const dismissHoverCard = useCallback(() => {
    disarmHoverShow();
    disarmHoverHide();
    setHoverCardOpen(false);
  }, [disarmHoverHide, disarmHoverShow]);

  useEffect(() => {
    return () => {
      disarmHoverShow();
      disarmHoverHide();
    };
  }, [disarmHoverHide, disarmHoverShow]);

  useEffect(() => {
    if (closeTriggers) dismissHoverCard();
  }, [closeTriggers, dismissHoverCard]);

  const armHoverShow = useCallback(() => {
    disarmHoverHide();
    disarmHoverShow();
    hoverShowTimerRef.current = window.setTimeout(() => {
      setHoverCardOpen(true);
      hoverShowTimerRef.current = null;
    }, 180);
  }, [disarmHoverHide, disarmHoverShow]);

  const armHoverHide = useCallback(() => {
    disarmHoverHide();
    hoverHideTimerRef.current = window.setTimeout(() => {
      disarmHoverShow();
      setHoverCardOpen(false);
      hoverHideTimerRef.current = null;
    }, 100);
  }, [disarmHoverHide, disarmHoverShow]);

  const rowPointerHandlers = {
    onPointerEnter: () => {
      if (closeTriggers) return;
      disarmHoverHide();
      armHoverShow();
    },
    onPointerLeave: () => {
      if (closeTriggers) return;
      armHoverHide();
    },
  };

  const hoverCardPointerHandlers = {
    onPointerEnter: disarmHoverHide,
    onPointerLeave: armHoverHide,
  };

  return {
    hoverCardOpen,
    dismissHoverCard,
    rowPointerHandlers,
    hoverCardPointerHandlers,
  };
}
