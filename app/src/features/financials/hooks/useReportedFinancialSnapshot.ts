/**
 * Reads live `financial_statement_fy*` assertions from `orgAssertionsApi.listOrgRecordFacts`
 * when an organization has no live trial balance lines on record.
 *
 * Dynamically imports `@api/domains/orgAssertions` only when enabled so `api.js`
 * stays tree-shaken and partial `@api` barrel mocks in sibling tests stay isolated.
 * No `any`, no dashes in prose.
 */

import { useCallback, useEffect, useState } from 'react';
import {
  extractReportedFinancialSnapshots,
  type ReportedFinancialSnapshot,
} from '../utils/reportedFinancialSnapshotModel';

export interface UseReportedFinancialSnapshotResult {
  loading: boolean;
  error: string | null;
  snapshots: readonly ReportedFinancialSnapshot[];
  latest: ReportedFinancialSnapshot | null;
  reload: () => void;
}

const EMPTY_SNAPSHOTS: readonly ReportedFinancialSnapshot[] = [];

// eslint-disable-next-line no-restricted-syntax -- Lazy-loaded only when live trial balance lines are empty so orgAssertions stays out of eager api.js.
const loadOrgAssertions = () => import('@api/domains/orgAssertions');

export function useReportedFinancialSnapshot(
  nonprofitId: string | null | undefined,
  enabled = true,
): UseReportedFinancialSnapshotResult {
  const canRead = Boolean(enabled && nonprofitId);

  const [snapshots, setSnapshots] = useState<readonly ReportedFinancialSnapshot[]>(EMPTY_SNAPSHOTS);
  const [loading, setLoading] = useState<boolean>(canRead);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setSnapshots(EMPTY_SNAPSHOTS);
      setLoading(false);
      setError(null);
      return undefined;
    }

    let cancelled = false;
    setLoading(true);
    setError(null);

    void loadOrgAssertions()
      .then((mod) => {
        if (typeof mod?.orgAssertionsApi?.listOrgRecordFacts !== 'function') {
          return { data: [], error: null };
        }
        return mod.orgAssertionsApi.listOrgRecordFacts(nonprofitId);
      })
      .then((res) => {
        if (cancelled) return;
        if (res.error) {
          setSnapshots(EMPTY_SNAPSHOTS);
          setError(res.error.message || 'Could not load reported financial snapshots.');
        } else {
          setSnapshots(extractReportedFinancialSnapshots(res.data ?? []));
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setSnapshots(EMPTY_SNAPSHOTS);
        setError('Could not load reported financial snapshots.');
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [enabled, nonprofitId, revision]);

  const reload = useCallback(() => {
    setRevision((n) => n + 1);
  }, []);

  return {
    loading,
    error,
    snapshots,
    latest: snapshots[0] ?? null,
    reload,
  };
}
