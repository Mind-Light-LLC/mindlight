/**
 * Expanded `calendar-matrix` model for the Deadlines card (`deadlines`).
 * Reads open application deadlines and milestones from `useGrantsPageData`,
 * supports urgency filtering, milestone completion via `grantMilestonesApi`,
 * and LOI/deadline prep briefs in the Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantMilestonesApi } from '@api';
import type {
  CalendarMatrixModel,
  ExpandedAction,
  ExpandedStencilContext,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { useGrantsOpenLink } from '../../openLink';
import {
  applicationFunder,
  applicationTitle,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import {
  deadlineCountdown,
  isOpenStatus,
  toDisplayStatus,
} from '../../../workspace-v2/portfolio/statusModel';
import { trailStageIndex } from '../../../workspace-v2/portfolio/trailStage';
import { openGrantSidePortalDraft } from '../../workbench/grantSidePortalBridge';
import {
  URGENCY_FILTERS,
  buildDeadlinePrepDraft,
  matchesUrgency,
  type UrgencyWindow,
} from '../../workbench/workbenchModels';

const OPEN_MILESTONE = new Set(['pending', 'in_progress']);
const DAY_FMT = new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' });
const DATE_FMT = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});

function isoDateOf(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const parsed = new Date(raw.trim());
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

interface CalendarItem {
  id: string;
  date: string;
  time: string;
  title: string;
  tag: string;
  accent: boolean;
  sortDays: number;
  row: EnrichedApplicationRow;
  deadlineLabel: string;
}

export function useDeadlinesExpandedModel(ctx: ExpandedStencilContext): CalendarMatrixModel {
  const data = useGrantsPageData();
  const { onOpenGrant } = useGrantsOpenLink();
  const [urgency, setUrgency] = useState<UrgencyWindow>('all');
  const [doneMilestones, setDoneMilestones] = useState<Record<string, boolean>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);
  const todayIso = useMemo(
    () =>
      new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
        .toISOString()
        .slice(0, 10),
    [now],
  );

  const periodFilter = ctx.initialFilter?.item ? null : (ctx.initialFilter?.period ?? null);

  const appById = useMemo(
    () => new Map(data.applications.map((row) => [row.id, row])),
    [data.applications],
  );

  const openDeadlines = useMemo(() => {
    return data.applications
      .filter((row) => isOpenStatus(row.status) && trailStageIndex(row) < 4)
      .map((row) => ({ row, deadline: resolveApplicationDeadline(row, now) }))
      .filter(({ deadline }) => !deadline.none && !deadline.windowClosed)
      .sort((a, b) => (a.deadline.days ?? 9999) - (b.deadline.days ?? 9999));
  }, [data.applications, now]);

  const openMilestones = useMemo(() => {
    return data.milestones
      .filter((ms) => {
        if (doneMilestones[ms.id] || !OPEN_MILESTONE.has(ms.status)) return false;
        const parent = appById.get(ms.application_id);
        return Boolean(parent && toDisplayStatus(parent.status).key !== 'declined');
      })
      .map((ms) => ({
        milestone: ms,
        parent: appById.get(ms.application_id)!,
        countdown: deadlineCountdown(ms.due_date, now),
      }))
      .sort((a, b) => (a.countdown.days ?? 9999) - (b.countdown.days ?? 9999));
  }, [appById, data.milestones, doneMilestones, now]);

  const items = useMemo<CalendarItem[]>(() => {
    const matchesPeriod = (iso: string | null) => !periodFilter || iso === periodFilter;
    const deadlineItems: CalendarItem[] = openDeadlines
      .filter(({ row, deadline }) => {
        const iso = isoDateOf(row.reminder_date ?? row.grant_opportunity?.deadline);
        return matchesPeriod(iso) && matchesUrgency(deadline.days, deadline.late, urgency);
      })
      .map(({ row, deadline }) => ({
        id: row.id,
        date: isoDateOf(row.reminder_date ?? row.grant_opportunity?.deadline) ?? todayIso,
        time: deadline.label,
        title: summaryOnly ? 'Open grant deadline' : applicationTitle(row),
        tag: summaryOnly ? toDisplayStatus(row.status).label : applicationFunder(row),
        accent: deadline.late || (deadline.days !== null && deadline.days <= 14),
        sortDays: deadline.days ?? 999,
        row,
        deadlineLabel: deadline.label,
      }));

    const milestoneItems: CalendarItem[] = openMilestones
      .filter(({ milestone, countdown }) => {
        const iso = isoDateOf(milestone.due_date);
        return matchesPeriod(iso) && matchesUrgency(countdown.days, countdown.overdue, urgency);
      })
      .map(({ milestone, parent, countdown }) => ({
        id: `ms-${milestone.id}`,
        date: isoDateOf(milestone.due_date) ?? todayIso,
        time: countdown.label,
        title: summaryOnly ? 'Grant milestone' : milestone.title,
        tag: summaryOnly ? 'Milestone' : applicationTitle(parent),
        accent: countdown.overdue,
        sortDays: countdown.days ?? 999,
        row: parent,
        deadlineLabel: countdown.label,
      }));

    return [...deadlineItems, ...milestoneItems].sort((a, b) => a.sortDays - b.sortDays);
  }, [openDeadlines, openMilestones, periodFilter, summaryOnly, todayIso, urgency]);

  const columns = useMemo<CalendarMatrixModel['columns']>(() => {
    const grouped = new Map<string, CalendarItem[]>();
    for (const item of items) {
      const bucket = grouped.get(item.date) ?? [];
      bucket.push(item);
      grouped.set(item.date, bucket);
    }
    return [...grouped.entries()].slice(0, 5).map(([iso, group]) => {
      const dateObj = new Date(`${iso}T00:00:00Z`);
      return {
        id: iso,
        dayLabel: Number.isNaN(dateObj.getTime()) ? iso : DAY_FMT.format(dateObj),
        dateLabel: Number.isNaN(dateObj.getTime()) ? '' : DATE_FMT.format(dateObj),
        today: iso === todayIso,
        events: group.slice(0, 4).map((ev) => ({
          id: ev.id,
          time: ev.time,
          title: ev.title,
          tag: ev.tag,
          accent: ev.accent,
        })),
      };
    });
  }, [items, todayIso]);

  const nextMilestone = openMilestones[0] ?? null;
  const nearestDeadline = openDeadlines[0] ?? null;
  const overdueCount = items.filter((item) => item.sortDays < 0).length;

  const headerActions: ExpandedAction[] = [];
  if (nextMilestone && !ctx.readOnlyActor && !summaryOnly) {
    headerActions.push({
      id: 'complete-next-milestone',
      label: 'Complete milestone',
      tone: 'primary',
      confirm: {
        prompt: `Mark milestone "${nextMilestone.milestone.title}" complete?`,
        confirmLabel: 'Mark complete',
      },
    });
  }
  if ((nearestDeadline || nextMilestone) && !summaryOnly) {
    headerActions.push({
      id: 'open-grant-workspace',
      label: 'Open grant workspace',
      tone: 'outline',
    });
  }
  if (nearestDeadline && !summaryOnly) {
    headerActions.push({
      id: 'prep-brief',
      label: 'Deadline prep brief',
      tone: 'outline',
    });
  }
  headerActions.push({ id: 'open-pipeline', label: 'Pipeline', tone: 'quiet' });

  const itemById = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);

  return {
    headline: `${items.length} due`,
    statusPill: overdueCount > 0 ? `${overdueCount} overdue` : 'On schedule',
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load grant deadlines.')
        : undefined),
    zeroLine: 'No open deadlines ahead.',
    lens: {
      activeId: urgency,
      chips: URGENCY_FILTERS.map((f) => ({ id: f.key, label: f.label })),
    },
    headerActions,
    columns,
    summary:
      items.length === 0
        ? 'No open grant deadlines or milestones in this window.'
        : `${openDeadlines.length} open ${openDeadlines.length === 1 ? 'deadline' : 'deadlines'} and ${openMilestones.length} open ${openMilestones.length === 1 ? 'milestone' : 'milestones'} on record.`,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setUrgency(chipId as UrgencyWindow);
      },
      onSelectItem: (itemId) => {
        if (summaryOnly) return;
        const found = itemById.get(itemId);
        if (!found) return;
        ctx.collapse();
        onOpenGrant(found.row.id);
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'open-grant-workspace' && !summaryOnly) {
          const targetRow = nearestDeadline?.row ?? nextMilestone?.parent;
          if (targetRow) {
            ctx.collapse();
            onOpenGrant(targetRow.id);
          }
          return;
        }
        if (actionId === 'open-pipeline') {
          ctx.open('applications');
          return;
        }
        if (actionId === 'prep-brief' && nearestDeadline && !summaryOnly) {
          openGrantSidePortalDraft(
            buildDeadlinePrepDraft(nearestDeadline.row, nearestDeadline.deadline.label, now),
            ctx.collapse,
          );
          return;
        }
        if (actionId === 'complete-next-milestone' && nextMilestone && !ctx.readOnlyActor) {
          const msId = nextMilestone.milestone.id;
          setErrorMsg(null);
          setDoneMilestones((prev) => ({ ...prev, [msId]: true }));
          try {
            const res = await grantMilestonesApi.update(msId, { status: 'done' });
            if (res.error) throw new Error(res.error.message);
            data.retry();
            ctx.onDataMutated?.(['deadlines', 'awards', 'reports']);
          } catch (err) {
            setDoneMilestones((prev) => {
              const next = { ...prev };
              delete next[msId];
              return next;
            });
            setErrorMsg(err instanceof Error ? err.message : 'Could not update milestone.');
          }
        }
      },
    },
  };
}
