import { useCallback, useEffect, useRef, useState } from 'react';
import type { PhilNotice } from '@api';
import { newestArrival } from './noticeModel';
import type { PhilInboxState } from './usePhilInbox';

export interface PhilNoticeAlertState {
  /** The notice to pop up, or null. It drops away once read anywhere. */
  alert: PhilNotice | null;
  /** "Later": hide the card and leave the notice unread in the inbox. */
  dismiss: () => void;
}

/**
 * Pops up the newest notice that arrives while this person has the workspace
 * open. The first successful read of a workspace is the baseline: whatever was
 * already waiting is in the inbox and its badge, so only rows that appear on a
 * later read count as new. Switching workspace starts a new baseline.
 */
export function usePhilNoticeAlert(inbox: PhilInboxState): PhilNoticeAlertState {
  const seen = useRef<{ scope: string; ids: Set<string> } | null>(null);
  const [alertId, setAlertId] = useState<string | null>(null);
  const { ready, scope, notices } = inbox;

  useEffect(() => {
    if (!ready || !scope) return;
    if (!seen.current || seen.current.scope !== scope) {
      seen.current = { scope, ids: new Set(notices.map((notice) => notice.id)) };
      setAlertId(null);
      return;
    }
    const ids = seen.current.ids;
    const arrival = newestArrival(notices, ids);
    for (const notice of notices) ids.add(notice.id);
    if (arrival) setAlertId(arrival.id);
  }, [ready, scope, notices]);

  const dismiss = useCallback(() => setAlertId(null), []);
  const current = alertId ? notices.find((notice) => notice.id === alertId) : undefined;
  return { alert: current && current.readAt === null ? current : null, dismiss };
}
