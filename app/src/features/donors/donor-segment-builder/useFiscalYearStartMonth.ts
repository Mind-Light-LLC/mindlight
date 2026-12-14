import { useEffect, useState } from 'react';
import { getNonprofitById } from '@api';
import { normalizeFiscalStartMonth } from '@lib/fiscalYear';

/**
 * The org's fiscal year start month, for the LYBUNT and SYBUNT segments.
 *
 * Read here rather than taken as a prop. `DonorsView` types its nonprofit as
 * `{ id?: string }` and the workspace object it forwards is not guaranteed to
 * carry every column, so a prop would resolve to undefined and silently fall
 * back to January for exactly the orgs that do not run on a calendar year. One
 * small read is cheaper than a segment that is quietly wrong.
 *
 * Soft-fails to 1 (calendar year) on any error, matching `useDonorSegments`:
 * the builder must not break because an org lookup failed. `getNonprofitById`
 * THROWS on error rather than returning `{ error }`, so the catch is load
 * bearing, not decorative.
 */
export function useFiscalYearStartMonth(nonprofitId?: string): number {
  const [startMonth, setStartMonth] = useState(1);

  useEffect(() => {
    let active = true;
    if (!nonprofitId) {
      setStartMonth(1);
      // Same cleanup on every path: an effect that returns a function on one
      // branch and undefined on another trips consistent-return, and the rule is
      // right that the asymmetry is worth removing rather than silencing.
      return () => {
        active = false;
      };
    }
    void (async () => {
      try {
        const row = (await getNonprofitById(nonprofitId)) as {
          fiscal_year_start_month?: number | null;
        } | null;
        if (active) setStartMonth(normalizeFiscalStartMonth(row?.fiscal_year_start_month));
      } catch {
        /* soft-fail: calendar year, which the panel labels on screen */
      }
    })();
    return () => {
      active = false;
    };
  }, [nonprofitId]);

  return startMonth;
}
