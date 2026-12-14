import { useEffect, useState } from 'react';
import { financialsApi } from '@api';

/**
 * Whether the Statements segment has anything to stand on.
 *
 * Statements derives a Statement of Financial Position from
 * `trial_balance_lines`, joined to `chart_of_accounts`. Measured against
 * production on 2026-08-25, BOTH tables hold zero rows for every one of the 629
 * live organisations, and always have. So this surface has never rendered a
 * figure for anyone, and offering it as a segment would be offering a door into
 * a room that does not exist yet.
 *
 * The check is deliberately two-step and cheap: no fiscal periods means no
 * trial balance can exist, so most orgs never reach the second read.
 *
 * A FAILED read is not the same as an empty one and must not hide the segment:
 * `@api` returns `{ data, error }` and never throws, so an unchecked call would
 * report "no statements" for an org whose query merely broke. On error the
 * segment is offered and `StatementsTab` renders its own read-failure state,
 * which is the surface that can actually say what went wrong.
 */
export type StatementsAvailability = 'checking' | 'available' | 'no-data' | 'read-failed';

export function useStatementsAvailable(nonprofitId?: string | null): StatementsAvailability {
  const [state, setState] = useState<StatementsAvailability>('checking');

  useEffect(() => {
    if (!nonprofitId) {
      setState('no-data');
      return undefined;
    }
    let cancelled = false;

    (async () => {
      const periods = await financialsApi.listFiscalPeriods(nonprofitId);
      if (cancelled) return;
      if (periods.error) {
        setState('read-failed');
        return;
      }
      const rows = (periods.data ?? []) as Array<{ id?: string }>;
      if (rows.length === 0) {
        setState('no-data');
        return;
      }

      // Any period carrying lines is enough to earn the segment; the tab's own
      // period picker decides which one to show.
      for (const period of rows) {
        if (!period?.id) continue;
        const lines = await financialsApi.listTrialBalanceLines(period.id);
        if (cancelled) return;
        if (lines.error) {
          setState('read-failed');
          return;
        }
        if (((lines.data ?? []) as unknown[]).length > 0) {
          setState('available');
          return;
        }
      }
      setState('no-data');
    })();

    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  return state;
}

/** The segment is offered when data backs it, or when we could not find out. */
export function statementsSegmentVisible(state: StatementsAvailability): boolean {
  return state === 'available' || state === 'read-failed';
}
