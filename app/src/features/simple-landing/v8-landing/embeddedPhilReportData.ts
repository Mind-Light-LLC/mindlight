import type { AudienceRoleKey } from './positionPersonasData';
import type { CommunityRoomSpec } from './workspaceGridTypes';

export interface ReportPreviewSpec {
  title: string;
  subtitle: string;
  metrics: ReadonlyArray<{ label: string; value: string; note: string }>;
  sections: readonly string[];
  exportLabel: string;
}

export function resolveReportSpec(
  stakeholderRole: AudienceRoleKey,
  room: CommunityRoomSpec,
): ReportPreviewSpec {
  if (stakeholderRole === 'foundations' || stakeholderRole === 'corporate') {
    return {
      title: 'Q4 Grantee Portfolio Docket',
      subtitle: 'Pacific Community Foundation · Live cited draft',
      metrics: [
        { label: 'Active grantees', value: '14 orgs', note: '11 on track' },
        { label: 'Q4 tranche ready', value: '$70,000', note: 'IRS verified' },
        { label: 'Program ratio avg', value: '87.4%', note: 'Board target 80%+' },
      ],
      sections: [
        'Milestone verification summary (Oak Street + 13 cohort orgs)',
        'IRS 501(c)(3) & CA Registry standing checks',
        'Recommended Q4 wire schedule pending Program Officer sign-off',
      ],
      exportLabel: 'Stage Docket for Board',
    };
  }
  return {
    title:
      room.tabId === 'grants'
        ? 'CalRecycle Grant Narrative & Budget'
        : 'Q4 Board Finance & Impact Report',
    subtitle: 'Oak Street Community Center · Live cited draft',
    metrics: [
      { label: 'Operating cash', value: '$218,400', note: '6.4 mo pace' },
      { label: 'Restricted grants', value: '$125,000', note: '0 violations' },
      { label: 'Program ratio', value: '88.8%', note: 'Form 990 ready' },
    ],
    sections: [
      'Mechanics Bank & QuickBooks reconciled Q4 ledger',
      'CalRecycle & Alameda County restricted class tie-out',
      '312 enrolled neighbors · 142 Saturday pantry households',
    ],
    exportLabel: 'Export Board Packet PDF',
  };
}
