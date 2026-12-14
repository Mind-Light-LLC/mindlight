import { useMemo } from 'react';
import { useQuickStartRecentActivity } from './useQuickStartRecentActivity';
import {
  getProfileCompleteness,
  type NonprofitProfileRowForCompleteness,
} from '../runtime/profileCompleteness';
import { isPhilQuickStartRankerEnabled } from '../runtime/philFeatureFlags';
import {
  EMPTY_UPCOMING_DEADLINES,
  type PhilQuickStartActivity,
  type QuickStartFeatureFlags,
  type QuickStartRankerInput,
} from '../runtime/quickStartTypes';

interface DataCensusDomain {
  count?: number | null;
  hasData?: boolean | null;
}

const extractDataCensus = (runtime: unknown): PhilQuickStartActivity => {
  if (!runtime || typeof runtime !== 'object') return null;
  const dataCensus = (runtime as { dataCensus?: unknown }).dataCensus;
  return dataCensus && typeof dataCensus === 'object'
    ? (dataCensus as PhilQuickStartActivity)
    : null;
};

const safeCount = (domain: DataCensusDomain | null | undefined, fallback: number): number => {
  const raw = Number(domain?.count ?? fallback);
  return Number.isFinite(raw) ? raw : 0;
};

export interface UsePhilQuickStartRankerInputParams {
  nonprofit:
    | NonprofitProfileRowForCompleteness
    | (Record<string, unknown> & { id?: string })
    | null
    | undefined;
  userId: string | null | undefined;
  teamLength: number;
  assistantRuntime: unknown;
}

export function usePhilQuickStartRankerInput(
  params: UsePhilQuickStartRankerInputParams,
): QuickStartRankerInput {
  const { nonprofit, userId, teamLength, assistantRuntime } = params;

  const nonprofitId =
    nonprofit && typeof (nonprofit as { id?: unknown }).id === 'string'
      ? ((nonprofit as { id?: string }).id ?? null)
      : null;

  /** Single source of truth for the ranker flag this render. Used for both
   *  the recent-activity fetch gate and the ranker featureFlags below so
   *  flag-off does not fire listWorkItems / listConversations on every mount. */
  const rankerEnabled = isPhilQuickStartRankerEnabled();

  const recentActivity = useQuickStartRecentActivity({
    nonprofitId,
    userId: userId ?? null,
    enabled: rankerEnabled,
  });

  return useMemo<QuickStartRankerInput>(() => {
    const dataCensus = extractDataCensus(assistantRuntime);
    const programsCount = safeCount(dataCensus?.programs, 0);
    const teamCount = safeCount(dataCensus?.team, teamLength);
    const financialsCount = safeCount(dataCensus?.financials, 0);

    const profileCompleteness = getProfileCompleteness({
      nonprofit: (nonprofit ?? null) as NonprofitProfileRowForCompleteness | null,
      counts: {
        programs: programsCount,
        team: teamCount,
        financials: financialsCount,
      },
    });

    const featureFlags: QuickStartFeatureFlags = {
      enableRankerV1: rankerEnabled,
      enableOpportunityCards: false,
      enableResumeCards: true,
    };

    return {
      profileCompleteness,
      dataCensus,
      recentActivity,
      upcomingDeadlines: EMPTY_UPCOMING_DEADLINES,
      featureFlags,
    };
  }, [assistantRuntime, nonprofit, rankerEnabled, recentActivity, teamLength]);
}
