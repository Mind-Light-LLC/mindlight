/**
 * Chart fixtures for the expanded stencils and the V8 chart tests: worst-case strings
 * (a 72-character organization name, a $12,450,000 figure) and Gantt and pyramid rows
 * that include narrow (under 34%) bars, so the outside-label rule is always exercised.
 */
import type { GanttLaneDatum } from '../../viewEvaluator';
import type { V8PyramidTier } from '../../v8Pyramid';

export const STRESS_ORG_NAME =
  'Greater Sacramento Valley Community Food Security and Housing Coalition';
export const STRESS_MONEY = '$12,450,000';

export function ganttLanes(stress: boolean): GanttLaneDatum[] {
  return [
    {
      id: 'l1',
      label: stress ? STRESS_ORG_NAME : 'CalFresh outreach',
      sublabel: 'Due Mar 14',
      startPct: 4,
      widthPct: 62,
      tone: 's1',
      amountLabel: stress ? '$12.5M' : '$148.4K',
    },
    {
      id: 'l2',
      label: 'Youth arts',
      sublabel: 'Report due',
      startPct: 30,
      widthPct: 8,
      tone: 's2',
      amountLabel: stress ? '$12.5M' : '$9.2K',
    },
    {
      id: 'l3',
      label: 'Capital fund',
      sublabel: 'Closing',
      startPct: 82,
      widthPct: 12,
      tone: 's3',
      amountLabel: '$40K',
      warn: true,
    },
    {
      id: 'l4',
      label: 'Pantry grant',
      sublabel: 'Active',
      startPct: 20,
      widthPct: 40,
      tone: 's4',
      amountLabel: '$75K',
    },
  ];
}

export function pyramidTiers(stress: boolean): V8PyramidTier[] {
  return [
    {
      tier: '$1M+',
      widthPct: 22,
      giftsLabel: '1 of 2 gifts',
      amountLabel: stress ? '$12.5M' : '$1M',
      status: '1 to go',
    },
    {
      tier: '$250K+',
      widthPct: 48,
      giftsLabel: '3 of 4 gifts',
      amountLabel: '$750K',
      status: 'Closing',
      active: true,
    },
    {
      tier: '$50K+',
      widthPct: 74,
      giftsLabel: '9 of 12 gifts',
      amountLabel: '$450K',
      status: 'On pace',
    },
    {
      tier: 'Under $50K',
      widthPct: 100,
      giftsLabel: '140 gifts',
      amountLabel: '$310K',
      status: 'Open',
    },
  ];
}
