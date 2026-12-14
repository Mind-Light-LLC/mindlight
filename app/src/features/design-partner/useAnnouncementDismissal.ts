/**
 * @module features/design-partner/useAnnouncementDismissal
 *
 * Whether the design partner announcement bar should show, and how to dismiss it.
 *
 * The shell owns this rather than the bar itself because the nav has to be
 * offset by the bar's height while it is visible, so both need the same answer
 * from the same source.
 */
import { useCallback, useState } from 'react';

const STORAGE_KEY = 'ml.announcement.design-partner.dismissed';

/** localStorage throws in private mode and in some embedded webviews. */
function readDismissed(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export interface AnnouncementDismissal {
  /** True when the bar should render and the nav should be offset. */
  visible: boolean;
  dismiss: () => void;
}

/**
 * `eligible` is the route decision (see `getRouteShellMeta`).
 *
 * `isMobile` turns the bar off on a phone. The strip is 38px tall and clips its
 * own sentence to an ellipsis there, so what a phone visitor actually sees is a
 * gold band and a truncated pitch. Becoming a design partner is a considered
 * commitment, and it is too early to be recruiting one from a cold mobile
 * visit. The rule lives here rather than at the call site because the nav
 * offset reads the same `visible`, and a bar that is hidden while the nav is
 * still pushed down by 38px is the failure this hook exists to prevent.
 */
export function useAnnouncementDismissal(
  eligible: boolean,
  isMobile = false,
): AnnouncementDismissal {
  const [dismissed, setDismissed] = useState<boolean>(readDismissed);

  const dismiss = useCallback(() => {
    setDismissed(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // A visitor who cannot persist the dismissal still gets it for this page
      // view; losing it on the next load is better than failing the click.
    }
  }, []);

  return { visible: eligible && !isMobile && !dismissed, dismiss };
}
