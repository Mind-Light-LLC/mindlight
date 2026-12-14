import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@contexts/AuthContext';
import { captureError, trackEvent } from '@lib/monitoring';

const DEFAULT_TIMEOUT_MS = 10 * 60 * 1000;
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'scroll', 'touchstart'] as const;

type SessionIdleTimeoutOptions = {
  enabled?: boolean;
  timeoutMs?: number;
  redirectTo?: string;
  context?: Record<string, any>;
  onTimeout?: () => void | Promise<void>;
};

export function useSessionIdleTimeout({
  enabled = true,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  redirectTo = '/logged-out?reason=timeout',
  context = {},
  onTimeout,
}: SessionIdleTimeoutOptions = {}) {
  const { user, signOut } = useAuth();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const timingOutRef = useRef(false);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const handleTimeout = useCallback(async () => {
    if (timingOutRef.current) return;
    timingOutRef.current = true;

    const timeoutContext = {
      ...context,
      timeoutMs,
      route:
        typeof window !== 'undefined'
          ? `${window.location.pathname}${window.location.search}`
          : null,
      userId: user?.id || null,
    };

    try {
      await onTimeout?.();
    } catch (error) {
      captureError(error, {
        ...timeoutContext,
        scope: 'session_idle_timeout_persist_failed',
      });
    }

    trackEvent('session_idle_timeout', timeoutContext);

    try {
      await signOut({ redirectTo });
    } catch (error) {
      captureError(error, {
        ...timeoutContext,
        scope: 'session_idle_timeout_signout_failed',
      });
      if (typeof window !== 'undefined') {
        window.location.replace(redirectTo);
      }
    }
  }, [context, onTimeout, redirectTo, signOut, timeoutMs, user?.id]);

  const resetTimer = useCallback(() => {
    if (!enabled || !user) return;
    timingOutRef.current = false;
    clearTimer();
    timerRef.current = setTimeout(() => {
      void handleTimeout();
    }, timeoutMs);
  }, [clearTimer, enabled, handleTimeout, timeoutMs, user]);

  useEffect(() => {
    if (!enabled || !user) {
      clearTimer();
      return undefined;
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        resetTimer();
      }
    };

    ACTIVITY_EVENTS.forEach((eventName) => document.addEventListener(eventName, resetTimer));
    document.addEventListener('visibilitychange', handleVisibilityChange);
    resetTimer();

    return () => {
      ACTIVITY_EVENTS.forEach((eventName) => document.removeEventListener(eventName, resetTimer));
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearTimer();
    };
  }, [clearTimer, enabled, resetTimer, user]);
}
