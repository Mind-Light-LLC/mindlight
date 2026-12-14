import React from 'react';
import { eventsApi, impactApi } from '@api';
import {
  mapRawEventRow,
  type EventOrgContextSummary,
  type PastEventItem,
} from '../composer/eventOrgDraft';

export function useEventOrgContext(
  nonprofitId?: string | null,
  nonprofitName?: string | null,
): {
  pastEvents: PastEventItem[];
  loadingPastEvents: boolean;
  orgContext: EventOrgContextSummary;
} {
  const defaultMonthYear = React.useMemo(
    () => new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' }).format(new Date()),
    [],
  );

  const [pastEvents, setPastEvents] = React.useState<PastEventItem[]>([]);
  const [loadingPastEvents, setLoadingPastEvents] = React.useState(false);
  const [orgContext, setOrgContext] = React.useState<EventOrgContextSummary>(() => ({
    orgName: nonprofitName?.trim() || 'Your Organization',
    causeLabel: 'Community nonprofit',
    missionSummary: '',
    recentNotes: [],
    seasonalPattern: defaultMonthYear,
  }));

  React.useEffect(() => {
    if (!nonprofitId) return undefined;
    let active = true;
    setLoadingPastEvents(true);

    Promise.allSettled([
      eventsApi.list(nonprofitId),
      impactApi.fetchOrgUnderstanding(nonprofitId),
    ]).then(([eventsRes, understandingRes]) => {
      if (!active) return;
      setLoadingPastEvents(false);

      if (eventsRes.status === 'fulfilled' && Array.isArray(eventsRes.value?.data)) {
        const rows = (eventsRes.value.data as Array<Record<string, unknown>>).map(mapRawEventRow);
        setPastEvents(rows);
      }

      if (
        understandingRes.status === 'fulfilled' &&
        understandingRes.value?.ok &&
        understandingRes.value.understanding
      ) {
        const u = understandingRes.value.understanding as Record<string, unknown>;
        const facets = Array.isArray(u.facets)
          ? (u.facets as Array<{ facet?: string; summary?: string }>)
          : [];
        const identityFacet = facets.find((f) => f.facet === 'identity');
        const recentConversations = Array.isArray(u.recentConversations)
          ? (u.recentConversations as Array<{ when?: string; summary?: string }>)
              .filter((c) => typeof c.summary === 'string' && c.summary.trim().length > 0)
              .map((c) => ({
                when: typeof c.when === 'string' ? c.when : 'Recent',
                summary: String(c.summary),
              }))
          : [];
        setOrgContext({
          orgName:
            typeof u.orgName === 'string' && u.orgName.trim()
              ? u.orgName.trim()
              : nonprofitName?.trim() || 'Your Organization',
          causeLabel:
            typeof u.causeLabel === 'string' && u.causeLabel.trim()
              ? u.causeLabel.trim()
              : 'Community nonprofit',
          missionSummary: identityFacet?.summary?.trim() || '',
          recentNotes: recentConversations,
          seasonalPattern:
            typeof u.seasonalPattern === 'string' && u.seasonalPattern.trim()
              ? u.seasonalPattern.trim()
              : defaultMonthYear,
        });
      }
    });

    return () => {
      active = false;
    };
  }, [nonprofitId, nonprofitName, defaultMonthYear]);

  return { pastEvents, loadingPastEvents, orgContext };
}
