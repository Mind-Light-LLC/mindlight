/**
 * Expanded stencil model (`graph-explorer` gantt, wide) for the `obligations` Compliance card.
 * Reads `useCompliancePageData()` and routes governed policy attestations through `posture.attest`.
 */
import { useState } from 'react';
import type {
  ExpandedAction,
  ExpandedActionEvent,
  ExpandedStencilContext,
  GanttLaneDatum,
  GraphExplorerModel,
} from '@features/widgets';
import type { PolicyKind } from '@mindlight/compliance';
import { useCompliancePageData } from '../data/CompliancePageDataProvider';
import {
  buildComplianceCardBriefDraft,
  openComplianceSidePortalDraft,
} from '../workbench/complianceSidePortalBridge';
import {
  formatUnreadableSourceName,
  obligationsFace,
  type ObligationsGroupRow,
} from './obligationsFace';
import { isObligationsSubTab, useComplianceCardDoors } from './postureCards';

/** Cap report deadline lanes shown in the expanded gantt so the chart stays scannable. */
const MAX_REPORT_LANES = 4;

function resolveOrgName(nonprofit: Record<string, unknown> | null): string {
  const raw = nonprofit?.name;
  return typeof raw === 'string' && raw.trim().length > 0 ? raw.trim() : 'Your organization';
}

const DOMAIN_LENS = [
  { id: 'all', label: 'All' },
  { id: 'filing', label: 'Federal filing' },
  { id: 'restricted-funds', label: 'Restricted funds' },
  { id: 'governance', label: 'Governance' },
  { id: 'reports', label: 'Reports' },
] as const;

const POLICY_BY_RULE_PREFIX: readonly (readonly [string, PolicyKind, string])[] = [
  ['conflict', 'conflict-of-interest', 'Conflict of interest policy'],
  ['whistleblower', 'whistleblower', 'Whistleblower policy'],
  ['retention', 'document-retention', 'Document retention policy'],
];

function laneFromGroup(group: ObligationsGroupRow, idx: number): GanttLaneDatum {
  const pct = group.total > 0 ? Math.round((group.met / group.total) * 100) : 0;
  const tones: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];
  const warn = group.notMet > 0 || group.comingDue > 0;
  const sublabel =
    group.notMet > 0
      ? `${group.notMet} not met`
      : group.comingDue > 0
        ? `${group.comingDue} coming due`
        : group.notChecked > 0
          ? `${group.notChecked} not checked`
          : 'All checked met';
  return {
    id: group.key,
    label: group.title,
    sublabel,
    startPct: 4,
    widthPct: Math.max(14, Math.min(92, pct > 0 ? pct : 18)),
    tone: tones[idx % tones.length] ?? 's1',
    amountLabel: `${group.met}/${group.total}`,
    warn,
  };
}

export function useObligationsExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useCompliancePageData();
  const face = obligationsFace(data);
  const doors = useComplianceCardDoors();
  const summaryOnly = ctx.visibility === 'summary';
  const filteredInit = isObligationsSubTab(ctx.initialFilter?.item)
    ? ctx.initialFilter.item
    : isObligationsSubTab(ctx.initialFilter?.category)
      ? ctx.initialFilter.category
      : null;
  const [activeLens, setActiveLens] = useState<string>(
    filteredInit ??
      (isObligationsSubTab(doors.initialObligationsTab) ? doors.initialObligationsTab : 'all'),
  );
  const [attesting, setAttesting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (face.state === 'loading') {
    return {
      loading: true,
      graph: null,
      callout: { eyebrow: 'Obligations', value: 'Checking', note: 'Reading compliance records.' },
      metrics: [],
      zeroLine: 'Checking obligations.',
    };
  }
  if (face.state === 'failed') {
    return {
      error: face.sentence,
      graph: null,
      callout: { eyebrow: 'Obligations', value: 'Unavailable', note: face.sentence },
      metrics: [],
      headerActions: summaryOnly ? [] : [{ id: 'recheck', label: 'Retry', tone: 'primary' }],
      handlers: {
        onAction: (event) => {
          if (event.actionId === 'recheck') data.retry();
        },
      },
      zeroLine: 'Obligations could not be checked.',
    };
  }
  if (face.state === 'empty') {
    return {
      graph: null,
      callout: { eyebrow: 'Obligations', value: 'None', note: face.sentence },
      metrics: [],
      headerActions: summaryOnly
        ? []
        : [{ id: 'open-verification', label: 'Open verification', tone: 'outline' }],
      handlers: {
        onAction: (event) => {
          if (event.actionId === 'open-verification') ctx.open('verification');
        },
      },
      zeroLine: face.sentence,
    };
  }
  if (face.state === 'hidden') {
    return {
      graph: null,
      callout: {
        eyebrow: 'Obligations',
        value: 'Unavailable',
        note: 'Compliance posture is hidden.',
      },
      metrics: [],
      zeroLine: 'Compliance posture is hidden.',
    };
  }

  const visibleGroups =
    activeLens === 'all' ? face.groups : face.groups.filter((g) => g.key === activeLens);

  const reportLanes: GanttLaneDatum[] =
    !summaryOnly &&
    (activeLens === 'all' || activeLens === 'reports') &&
    face.nextReportOwed.state === 'ready'
      ? face.nextReportOwed.activeItems.slice(0, MAX_REPORT_LANES).map((item, idx) => {
          const days = item.daysRemaining ?? 90;
          const clamped = Math.max(0, Math.min(180, days));
          const startPct = Math.max(4, Math.min(72, Math.round((clamped / 180) * 65)));
          const widthPct = item.urgency === 'overdue' ? 16 : item.urgency === 'due_soon' ? 24 : 34;
          return {
            id: `report-${item.id}`,
            label: item.grantOrFilingTitle,
            sublabel: item.statusLabel,
            startPct,
            widthPct,
            tone: idx % 2 === 0 ? 's2' : 's3',
            amountLabel: item.dueDate ? item.dueDate.slice(0, 10) : 'Unscheduled',
            warn: item.urgency === 'overdue' || item.urgency === 'due_soon',
          };
        })
      : [];

  const lanes: GanttLaneDatum[] = [
    ...visibleGroups.map((g, idx) => laneFromGroup(g, idx)),
    ...reportLanes,
  ];

  const attestable = !summaryOnly
    ? (POLICY_BY_RULE_PREFIX.find(([prefix]) =>
        (data.posture?.obligations ?? []).some(
          (o) =>
            o.domain === 'governance' &&
            o.status !== 'met' &&
            (o.id.toLowerCase().includes(prefix) || o.title.toLowerCase().includes(prefix)),
        ),
      ) ?? null)
    : null;

  const headerActions: ExpandedAction[] = [];
  if (!summaryOnly && attestable && data.canAct && data.bodies?.posture.attest) {
    headerActions.push({
      id: `attest:${attestable[1]}`,
      label: attesting ? 'Recording...' : `Attest ${attestable[2]}`,
      tone: 'primary',
      disabled: attesting,
      confirm: {
        prompt: `Attest that ${attestable[2]} is in place and write it to the audit trail?`,
        confirmLabel: 'Attest policy',
      },
    });
  }
  if (!summaryOnly) {
    headerActions.push({
      id: 'draft-brief',
      label: 'Draft compliance brief',
      tone: 'outline',
    });
    headerActions.push({ id: 'recheck', label: 'Recheck', tone: 'quiet' });
  }

  const orgName = resolveOrgName(data.nonprofit);

  const onAction = async (event: ExpandedActionEvent) => {
    setActionError(null);
    if (event.actionId === 'recheck') {
      data.retry();
      return;
    }
    if (event.actionId === 'draft-brief') {
      openComplianceSidePortalDraft(
        buildComplianceCardBriefDraft('obligations', 'Obligations', orgName),
        ctx.collapse,
      );
      return;
    }
    if (event.actionId.startsWith('attest:') && data.bodies?.posture.attest) {
      const policy = event.actionId.slice('attest:'.length) as PolicyKind;
      setAttesting(true);
      try {
        const res = await data.bodies.posture.attest(policy);
        if (res.error) {
          setActionError(res.error.message || 'Could not record policy attestation.');
          return;
        }
        ctx.onDataMutated?.(['obligations']);
      } finally {
        setAttesting(false);
      }
    }
  };

  const onSelectItem = (itemId: string) => {
    if (isObligationsSubTab(itemId)) {
      if (activeLens === itemId) {
        doors.onOpenSurface(`verification:${itemId}`);
      } else {
        setActiveLens(itemId);
      }
      return;
    }
    if (itemId.startsWith('report-') && !summaryOnly) {
      setActiveLens('reports');
      openComplianceSidePortalDraft(
        buildComplianceCardBriefDraft('obligations', 'Obligations', orgName),
        ctx.collapse,
      );
    }
  };

  const nextReport = face.nextReportOwed.state === 'ready' ? face.nextReportOwed.nextReport : null;
  const callout =
    face.unreadableSources.length > 0
      ? {
          eyebrow: 'Unchecked records',
          value: `${face.unreadableSources.length} unreadable`,
          note: summaryOnly
            ? 'Some compliance sources could not be checked.'
            : `Could not read: ${face.unreadableSources.map(formatUnreadableSourceName).join(', ')}.`,
        }
      : nextReport && !summaryOnly
        ? {
            eyebrow: 'Next report owed',
            value: nextReport.dueDate ? nextReport.dueDate.slice(0, 10) : nextReport.statusLabel,
            note: `${nextReport.grantOrFilingTitle} (${nextReport.funderOrAuthority})`,
          }
        : {
            eyebrow: 'Compliance posture',
            value: face.line,
            note:
              face.tally.notMet > 0
                ? `${face.tally.notMet} obligations need attention.`
                : 'Every checked obligation is on track.',
          };

  return {
    headline: face.line,
    statusPill:
      face.tally.notMet > 0
        ? `${face.tally.notMet} not met`
        : face.tally.comingDue > 0
          ? `${face.tally.comingDue} coming due`
          : 'On track',
    error: actionError ?? undefined,
    lens: {
      chips: [...DOMAIN_LENS],
      activeId: activeLens,
    },
    graph:
      lanes.length > 0
        ? {
            kind: 'gantt',
            lanes,
            axis: ['Now', '60d', '180d'],
            todayPct: 10,
          }
        : null,
    callout,
    metrics: [
      { label: 'Met', value: String(face.tally.met) },
      { label: 'Coming due', value: String(face.tally.comingDue) },
      { label: 'Not met', value: String(face.tally.notMet) },
      { label: 'Not checked', value: String(face.tally.notChecked) },
    ],
    headerActions,
    handlers: {
      onSelectChip: (ev) => {
        if (ev.groupId === 'lens') setActiveLens(ev.chipId);
      },
      onSelectItem,
      onAction,
    },
    zeroLine: 'No obligations apply on record.',
  };
}
