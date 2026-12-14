import { useEffect, useRef } from 'react';
import { clearTabSessionDraft, writeTabSessionDraft } from '@lib/tabSessionDraftStorage';

type Options = {
  enabled: boolean;
  storageKey: string | null;
  kind: string;
  /** Return null to remove any existing draft for this key. */
  getPayload: () => unknown | null;
};

/**
 * Persists a JSON snapshot when the tab goes to background or is torn down (pagehide).
 */
export function useTabSessionDraftPersistence({
  enabled,
  storageKey,
  kind,
  getPayload,
}: Options): void {
  const getPayloadRef = useRef(getPayload);
  getPayloadRef.current = getPayload;

  useEffect(() => {
    if (!enabled || !storageKey) return undefined;

    const flush = () => {
      const payload = getPayloadRef.current();
      if (payload == null) {
        clearTabSessionDraft(storageKey);
        return;
      }
      writeTabSessionDraft(storageKey, kind, payload);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        flush();
      }
    };

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [enabled, storageKey, kind]);
}
