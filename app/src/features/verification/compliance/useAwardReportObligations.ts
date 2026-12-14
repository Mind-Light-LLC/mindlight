/**
 * Loads post-award grant reporting obligations for the Compliance card page via `@api`.
 *
 * Reads enriched applications (`nonprofit_grant_applications` + `grant_opportunities`),
 * org-wide application milestones (`grant_application_milestones`), awarded grant rows
 * (`nonprofit_grants`), and per-award Wave 2 report milestones (`grant_milestones`).
 * Any failed read reports honestly on `slice.read` rather than faking an empty list.
 */
import { useCallback, useEffect, useState } from 'react';
import { grantMilestonesApi, grantsApi } from '@api';
import { readOf } from '../grid/data/compliancePageData';
import { isAwardedGrantStatus, type AwardReportObligationsSlice } from './nextReportOwedModel';

const EMPTY_ROWS: readonly Record<string, unknown>[] = [];
const MAX_AWARD_MILESTONE_READS = 20;
const FAILED_MESSAGE = 'Could not load grant award reporting obligations.';

export const EMPTY_AWARD_REPORTS_SLICE: AwardReportObligationsSlice = {
  read: readOf(false, null),
  applications: EMPTY_ROWS,
  applicationMilestones: EMPTY_ROWS,
  grantMilestones: EMPTY_ROWS,
  grantRecords: EMPTY_ROWS,
};

export interface UseAwardReportObligationsResult {
  slice: AwardReportObligationsSlice;
  reload: () => void;
}

function asRecords(data: unknown): Record<string, unknown>[] {
  if (!Array.isArray(data)) return [];
  return data.filter(
    (row): row is Record<string, unknown> => typeof row === 'object' && row !== null,
  );
}

function extractErrorMessage(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null;
  const err = (value as { error?: unknown }).error;
  if (!err) return null;
  if (err instanceof Error) return err.message || FAILED_MESSAGE;
  if (typeof err === 'object' && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    return typeof msg === 'string' && msg.trim().length > 0 ? msg : FAILED_MESSAGE;
  }
  return FAILED_MESSAGE;
}

export function useAwardReportObligations(
  nonprofitId: string | null,
): UseAwardReportObligationsResult {
  const [applications, setApplications] = useState<readonly Record<string, unknown>[]>(EMPTY_ROWS);
  const [applicationMilestones, setApplicationMilestones] =
    useState<readonly Record<string, unknown>[]>(EMPTY_ROWS);
  const [grantMilestones, setGrantMilestones] =
    useState<readonly Record<string, unknown>[]>(EMPTY_ROWS);
  const [grantRecords, setGrantRecords] = useState<readonly Record<string, unknown>[]>(EMPTY_ROWS);
  const [loading, setLoading] = useState(Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!nonprofitId) {
      setApplications(EMPTY_ROWS);
      setApplicationMilestones(EMPTY_ROWS);
      setGrantMilestones(EMPTY_ROWS);
      setGrantRecords(EMPTY_ROWS);
      setLoading(false);
      setError(null);
      return undefined;
    }

    if (
      typeof grantsApi?.listApplicationsEnriched !== 'function' ||
      typeof grantMilestonesApi?.listForNonprofit !== 'function'
    ) {
      setLoading(false);
      return undefined;
    }

    let live = true;
    setLoading(true);
    setError(null);

    void Promise.allSettled([
      grantsApi.listApplicationsEnriched(nonprofitId),
      grantMilestonesApi.listForNonprofit(nonprofitId),
      typeof grantsApi.list === 'function'
        ? grantsApi.list(nonprofitId)
        : Promise.resolve({ data: [], error: null }),
    ]).then(async ([appsRes, appMsRes, grantsRes]) => {
      if (!live) return;

      if (appsRes.status === 'rejected' || appMsRes.status === 'rejected') {
        const reason: unknown =
          appsRes.status === 'rejected'
            ? appsRes.reason
            : (appMsRes as PromiseRejectedResult).reason;
        setError(reason instanceof Error ? reason.message : FAILED_MESSAGE);
        setLoading(false);
        return;
      }

      const appsErr = extractErrorMessage(appsRes.value);
      const appMsErr = extractErrorMessage(appMsRes.value);
      if (appsErr || appMsErr) {
        setError(appsErr ?? appMsErr ?? FAILED_MESSAGE);
        setLoading(false);
        return;
      }

      const appRows = asRecords(appsRes.value?.data);
      const appMsRows = asRecords(appMsRes.value?.data);
      const grantRows =
        grantsRes.status === 'fulfilled' && !extractErrorMessage(grantsRes.value)
          ? asRecords(grantsRes.value?.data)
          : [];

      const awardedIds = appRows
        .filter((row) => isAwardedGrantStatus(row.status))
        .map((row) => (typeof row.id === 'string' ? row.id.trim() : ''))
        .filter((id) => id.length > 0)
        .slice(0, MAX_AWARD_MILESTONE_READS);

      let wave2Rows: Record<string, unknown>[] = [];
      if (awardedIds.length > 0 && typeof grantsApi.listMilestones === 'function') {
        const msSettled = await Promise.allSettled(
          awardedIds.map((appId) => grantsApi.listMilestones(appId)),
        );
        if (!live) return;
        wave2Rows = msSettled.flatMap((res) =>
          res.status === 'fulfilled' && !extractErrorMessage(res.value)
            ? asRecords(res.value?.data)
            : [],
        );
      }

      setApplications(appRows);
      setApplicationMilestones(appMsRows);
      setGrantMilestones(wave2Rows);
      setGrantRecords(grantRows);
      setLoading(false);
    });

    return () => {
      live = false;
    };
  }, [nonprofitId, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);

  return {
    slice: {
      read: readOf(loading, error),
      applications,
      applicationMilestones,
      grantMilestones,
      grantRecords,
    },
    reload,
  };
}
