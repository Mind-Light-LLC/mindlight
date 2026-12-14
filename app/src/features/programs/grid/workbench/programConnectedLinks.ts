/**
 * Programs card-page open-card URL hook and live cross-workspace Connected pills
 * derived from `ProgramsPageData` while respecting role-tier donor visibility.
 */
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { readCardParam, writeCardParam } from '@features/widgets';
import type { CardRegistry, CardViewer, CrossWorkspaceCardLink } from '@features/widgets';
import { DASHBOARD_TAB_PARAM } from '@lib/dashboardTabs';
import type { ProgramsPageData } from '../data/programsPageData';
import { cardForTabId } from '../deepLinks';

export function useProgramsOpenCard(registry: CardRegistry, routeTabId: string | null | undefined) {
  const [params, setParams] = useSearchParams();
  const openCard = readCardParam(params.toString());
  const tabParam = params.get(DASHBOARD_TAB_PARAM);
  const linked = cardForTabId(tabParam) ?? cardForTabId(routeTabId);
  const applied = useRef<string | null>(null);
  const setOpenCard = (key: string | null) =>
    setParams((prev) => new URLSearchParams(writeCardParam(prev.toString(), key)), {
      replace: true,
    });
  useEffect(() => {
    const link = `${tabParam ?? ''}|${routeTabId ?? ''}`;
    if (applied.current === link) return;
    applied.current = link;
    if (!linked || openCard || !registry.modules.has(linked)) return;
    setParams(
      (prev) => {
        const next = new URLSearchParams(writeCardParam(prev.toString(), linked));
        if (tabParam?.includes(':')) next.set(DASHBOARD_TAB_PARAM, 'programs');
        return next;
      },
      { replace: true },
    );
  }, [linked, openCard, registry, routeTabId, setParams, tabParam]);
  return { openCard, setOpenCard };
}

export function buildProgramConnectedLinks(
  data: ProgramsPageData,
  viewer: CardViewer,
): readonly CrossWorkspaceCardLink[] {
  const count = data.programs.length;
  const programLabel =
    count > 0 ? `${count} ${count === 1 ? 'program' : 'programs'}` : 'Program portfolio';
  const canSeeDonors = viewer.tier >= 0 && viewer.tier <= 4;

  return [
    {
      id: 'programs-to-grants',
      targetPage: 'grants',
      targetCardKey: 'awards',
      workspaceLabel: 'Grants',
      detail: `${programLabel} · Awards & obligations`,
    },
    {
      id: 'programs-to-finances',
      targetPage: 'finances',
      targetCardKey: 'funds',
      workspaceLabel: 'Finances',
      detail: 'Restricted funds & program spend',
    },
    ...(canSeeDonors
      ? [
          {
            id: 'programs-to-donors',
            targetPage: 'donors' as const,
            targetCardKey: 'giving',
            workspaceLabel: 'Donors',
            detail: 'Designated giving YTD',
          },
        ]
      : []),
  ];
}
