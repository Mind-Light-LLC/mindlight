import { useEffect, useMemo, useState } from 'react';
import { grantsApi } from '@api';
import type { FinancialTransaction } from '@/types/financials';
import {
  buildReportingReadiness,
  type GiftReadinessLike,
  type GrantReadinessLike,
  type ReportingReadiness,
} from '../utils/reportingReadinessModel';

export type UseReportingReadinessArgs = {
  nonprofitId?: string | null;
  /** Prefer live finance transactions already loaded by the workspace. */
  transactions?: FinancialTransaction[] | null;
  /** Prefer live donations already loaded by the workspace. */
  gifts?: GiftReadinessLike[] | null;
};

/**
 * Builds reporting readiness from in-memory finance/donor rows plus grant applications.
 * Pure counts share rules with Phil `get_reporting_readiness`.
 */
export function useReportingReadiness({
  nonprofitId,
  transactions = [],
  gifts = [],
}: UseReportingReadinessArgs): {
  readiness: ReportingReadiness;
  loading: boolean;
  /** Set when the grant read failed. Grant counts in `readiness` are then unknown. */
  error: string | null;
} {
  const [grants, setGrants] = useState<GrantReadinessLike[]>([]);
  const [loadingGrants, setLoadingGrants] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!nonprofitId) {
      setGrants([]);
      setError(null);
      return undefined;
    }
    setLoadingGrants(true);
    setError(null);
    (async () => {
      try {
        const { data, error: readError } = await grantsApi.listApplications(nonprofitId);
        if (cancelled) return;
        if (readError || !Array.isArray(data)) {
          setGrants([]);
          setError(
            readError && typeof readError === 'object' && 'message' in readError
              ? String((readError as { message?: string }).message || 'Grants could not be loaded.')
              : 'Grants could not be loaded.',
          );
        } else {
          setError(null);
          setGrants(
            data.map((row: Record<string, unknown>) => ({
              id: row.id != null ? String(row.id) : null,
              status: (row.status as string | null) ?? null,
              program_id: (row.program_id as string | null) ?? null,
              deadline: (row.deadline as string | null) ?? (row.due_date as string | null) ?? null,
              amount_awarded: row.amount_awarded as number | string | null,
              decision_date: (row.decision_date as string | null) ?? null,
            })),
          );
        }
      } catch {
        if (!cancelled) {
          setGrants([]);
          setError('Grants could not be loaded.');
        }
      } finally {
        if (!cancelled) setLoadingGrants(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nonprofitId]);

  const readiness = useMemo(
    () =>
      buildReportingReadiness({
        transactions: transactions ?? [],
        grants,
        gifts: gifts ?? [],
      }),
    [transactions, grants, gifts],
  );

  return { readiness, loading: loadingGrants, error };
}
