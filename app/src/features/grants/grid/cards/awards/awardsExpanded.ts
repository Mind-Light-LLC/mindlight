/**
 * Expanded `graph-explorer` (gantt) model for the Awards and obligations card (`awards`).
 * Reads awarded applications and their compliance milestones from `useGrantsPageData`,
 * maps each award onto a Gantt lane (using outside-bar labels when narrow), supports
 * restriction filtering and milestone completion via `grantMilestonesApi`, and launches
 * Award Acceptance briefs in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantMilestonesApi } from '@api';
import {
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedStencilContext,
  type GanttLaneDatum,
  type GraphExplorerModel,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import {
  applicationFunder,
  applicationTitle,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import { deadlineCountdown } from '../../../workspace-v2/portfolio/statusModel';
import { recordedRestriction, restrictionLabel } from './awardRestriction';
import {
  buildAwardAcceptanceDraft,
  formatUsdCompact,
  launchGrantsSidePortalDraft,
} from './awardsSidePortal';

type AwardLens = 'all' | 'restricted' | 'unrestricted';

const LANE_TONES: readonly GanttLaneDatum['tone'][] = ['s1', 's2', 's3', 's4'];

function numericAmount(raw: unknown): number | null {
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

export function useAwardsExpandedModel(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useGrantsPageData();
  const { onOpenGrant } = useGrantsOpenLink();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);
  const [lens, setLens] = useState<AwardLens>('all');
  const [doneMilestones, setDoneMilestones] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const awards = useMemo(() => {
    const rows = applicationsInLens(data.applications, APPLICATIONS_LENS_VIEWS.awards, now);
    return rows.map((row) => {
      const own = data.milestones.filter(
        (ms) => ms.application_id === row.id && !doneMilestones[ms.id],
      );
      const openOwn = own.filter((ms) => ms.status !== 'done');
      const restriction = recordedRestriction(
        row.notes,
        own.map((ms) => ms.description),
      );
      return {
        row,
        title: applicationTitle(row),
        funder: applicationFunder(row),
        amount: numericAmount(row.amount_awarded),
        restriction,
        openMilestones: openOwn,
        nextDue: openOwn.find((ms) => Boolean(ms.due_date))?.due_date ?? null,
      };
    });
  }, [data.applications, data.milestones, doneMilestones, now]);

  const filtered = useMemo(() => {
    if (lens === 'restricted') {
      return awards.filter(
        (a) => a.restriction === 'Program Restricted' || a.restriction === 'Time Restricted',
      );
    }
    if (lens === 'unrestricted') {
      return awards.filter((a) => a.restriction === 'Unrestricted');
    }
    return awards;
  }, [awards, lens]);

  const totalAmount = useMemo(
    () => filtered.reduce((sum, item) => sum + (item.amount ?? 0), 0),
    [filtered],
  );
  const maxAmount = useMemo(
    () => Math.max(1, ...filtered.map((item) => item.amount ?? 0)),
    [filtered],
  );
  const openObligations = useMemo(
    () => filtered.flatMap((item) => item.openMilestones),
    [filtered],
  );
  const nextObligation = openObligations[0] ?? null;

  const lanes: GanttLaneDatum[] = filtered.slice(0, 6).map((item, idx) => {
    const pct = item.amount ? Math.round((item.amount / maxAmount) * 76) : 28;
    const widthPct = Math.max(16, Math.min(82, pct));
    const startPct = Math.min(18, idx * 4);
    const overdue = item.openMilestones.some((ms) => deadlineCountdown(ms.due_date, now).overdue);
    return {
      id: item.row.id,
      label: summaryOnly ? `Award ${idx + 1}` : item.title,
      sublabel: summaryOnly
        ? restrictionLabel(item.restriction)
        : [item.funder, restrictionLabel(item.restriction)].join(' · '),
      startPct,
      widthPct,
      tone: LANE_TONES[idx % LANE_TONES.length],
      amountLabel: item.amount ? compactSlotMoney(item.amount, 'pill') : 'Recorded',
      warn: overdue,
    };
  });

  const leadAward = filtered[0] ?? null;
  const headerActions: ExpandedAction[] = [];
  if (nextObligation && !ctx.readOnlyActor && !summaryOnly) {
    headerActions.push({
      id: 'complete-obligation',
      label: 'Complete report',
      tone: 'primary',
      confirm: {
        prompt: `Mark compliance obligation "${nextObligation.title}" completed?`,
        confirmLabel: 'Mark completed',
      },
    });
  }
  if (leadAward && !summaryOnly) {
    headerActions.push({
      id: 'open-grant-workspace',
      label: 'Open grant workspace',
      tone: 'outline',
    });
    headerActions.push({ id: 'acceptance-brief', label: 'Acceptance brief', tone: 'outline' });
  }
  headerActions.push({ id: 'open-reports', label: 'Funder reports', tone: 'quiet' });

  const restrictedCount = filtered.filter(
    (a) => a.restriction === 'Program Restricted' || a.restriction === 'Time Restricted',
  ).length;

  return {
    headline:
      totalAmount > 0 ? compactSlotMoney(totalAmount, 'header') : `${filtered.length} awards`,
    statusPill: `${openObligations.length} open reports`,
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load recorded awards.')
        : undefined),
    zeroLine: 'No grant awards on record yet.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All awards' },
        { id: 'restricted', label: 'Restricted' },
        { id: 'unrestricted', label: 'Unrestricted' },
      ],
    },
    headerActions,
    graph:
      lanes.length > 0
        ? {
            kind: 'gantt',
            lanes,
            axis: ['Awarded', 'Mid-term', 'Report due'],
            todayPct: 38,
          }
        : null,
    callout: {
      eyebrow: 'Active awards',
      value: totalAmount > 0 ? formatUsdCompact(totalAmount) : `${filtered.length} recorded`,
      note:
        openObligations.length > 0
          ? `${restrictedCount} restricted, ${openObligations.length} open reporting ${openObligations.length === 1 ? 'obligation' : 'obligations'} tracked.`
          : `${filtered.length} recorded ${filtered.length === 1 ? 'award' : 'awards'} with no open milestones overdue.`,
    },
    metrics: [
      { label: 'Awards', value: String(filtered.length) },
      { label: 'Restricted', value: String(restrictedCount) },
      { label: 'Open obligations', value: String(openObligations.length) },
      { label: 'Next due', value: nextObligation?.due_date ?? 'Not scheduled' },
    ],
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId as AwardLens);
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'open-grant-workspace' && leadAward && !summaryOnly) {
          ctx.collapse();
          onOpenGrant(leadAward.row.id, 'export');
          return;
        }
        if (actionId === 'open-reports') {
          ctx.open('reports');
          return;
        }
        if (actionId === 'acceptance-brief' && leadAward && !summaryOnly) {
          launchGrantsSidePortalDraft(
            buildAwardAcceptanceDraft({
              id: leadAward.row.id,
              title: leadAward.title,
              funder: leadAward.funder,
              amountLabel: formatUsdCompact(leadAward.amount),
              restriction: leadAward.restriction,
              reportDueDate: leadAward.nextDue,
            }),
            ctx.collapse,
          );
          return;
        }
        if (actionId === 'complete-obligation' && nextObligation && !ctx.readOnlyActor) {
          setErrorMsg(null);
          try {
            const res = await grantMilestonesApi.update(nextObligation.id, { status: 'done' });
            if (res.error) throw new Error(res.error.message || 'Could not update obligation.');
            setDoneMilestones((prev) => ({ ...prev, [nextObligation.id]: true }));
            data.retry();
            ctx.onDataMutated?.(['awards', 'reports', 'deadlines']);
          } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : 'Could not update obligation.');
          }
        }
      },
    },
  };
}
