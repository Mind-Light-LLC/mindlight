import { useEffect, useRef, useState } from 'react';

interface UseFreshWorkspaceResetParams {
  enabled: boolean;
  authSessionLoading: boolean;
  userId?: string;
  signOut: (opts?: { redirectTo?: string | null }) => Promise<{ error?: unknown } | undefined>;
  onResetComplete: () => void;
}

export function useFreshWorkspaceReset({
  enabled,
  authSessionLoading,
  userId,
  signOut,
  onResetComplete,
}: UseFreshWorkspaceResetParams): boolean {
  const clearingRef = useRef(false);
  const [preparing, setPreparing] = useState(false);

  useEffect(() => {
    if (!enabled || authSessionLoading) return undefined;

    if (!userId && !clearingRef.current) {
      onResetComplete();
      return undefined;
    }

    if (!userId || clearingRef.current) return undefined;

    clearingRef.current = true;
    setPreparing(true);
    let cancelled = false;

    void (async () => {
      try {
        await signOut({ redirectTo: null });
      } finally {
        clearingRef.current = false;
        setPreparing(false);
      }
      if (!cancelled) onResetComplete();
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled, authSessionLoading, userId, signOut, onResetComplete]);

  return enabled || preparing;
}
