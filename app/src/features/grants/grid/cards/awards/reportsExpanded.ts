/**
 * Expanded `media-gallery` model for the Funder reports card (`reports`).
 * Reads awarded applications and their reporting milestones from `useGrantsPageData`,
 * supports status filtering, status updates via `grantMilestonesApi` + `grantAuditEventsApi`
 * (with confirmation before marking submitted), and compliance report drafting in the
 * Side Portal. No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantAuditEventsApi, grantMilestonesApi } from '@api';
import type { ExpandedAction, ExpandedStencilContext, MediaGalleryModel } from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import {
  applicationFunder,
  applicationTitle,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import {
  buildFunderComplianceReportDraft,
  formatUsdCompact,
  launchGrantsSidePortalDraft,
} from './awardsSidePortal';

type ReportStatus = 'pending' | 'in_progress' | 'submitted';
type ReportLens = 'all' | ReportStatus;
type ReportMode = 'draft' | 'in_progress' | 'submitted';

const STATUS_LABELS: Record<ReportStatus, string> = {
  pending: 'Pending',
  in_progress: 'In progress',
  submitted: 'Submitted',
};

interface ReportingObligation {
  id: string;
  applicationId: string;
  milestoneId: string | null;
  title: string;
  funder: string;
  amountLabel: string;
  dueLabel: string;
  status: ReportStatus;
}

function numericAmount(raw: unknown): number | null {
  const value = typeof raw === 'string' && raw.trim() !== '' ? Number(raw) : raw;
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
}

function mapMilestoneStatus(status: string | undefined): ReportStatus {
  if (status === 'done') return 'submitted';
  if (status === 'in_progress') return 'in_progress';
  return 'pending';
}

export function useReportsExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useGrantsPageData();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);

  const [lens, setLens] = useState<ReportLens>('all');
  const [mode, setMode] = useState<ReportMode>('draft');
  const [statusOverrides, setStatusOverrides] = useState<Record<string, ReportStatus>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const obligations = useMemo<ReportingObligation[]>(() => {
    const awards = applicationsInLens(data.applications, APPLICATIONS_LENS_VIEWS.awards, now);
    return awards.map((award) => {
      const milestone = data.milestones.find((ms) => ms.application_id === award.id) ?? null;
      const key = milestone?.id ?? `obligation-${award.id}`;
      return {
        id: key,
        applicationId: award.id,
        milestoneId: milestone?.id ?? null,
        title: applicationTitle(award),
        funder: applicationFunder(award),
        amountLabel: formatUsdCompact(numericAmount(award.amount_awarded)),
        dueLabel: milestone?.due_date
          ? `Due ${milestone.due_date}`
          : 'Schedule kept in funder grant notice',
        status: statusOverrides[key] ?? mapMilestoneStatus(milestone?.status),
      };
    });
  }, [data.applications, data.milestones, now, statusOverrides]);

  const filtered = useMemo(
    () => (lens === 'all' ? obligations : obligations.filter((item) => item.status === lens)),
    [lens, obligations],
  );

  const byId = useMemo(() => new Map(filtered.map((item) => [item.id, item])), [filtered]);

  const updateStatus = async (item: ReportingObligation, next: ReportStatus) => {
    if (ctx.readOnlyActor) return;
    setErrorMsg(null);
    setStatusOverrides((prev) => ({ ...prev, [item.id]: next }));
    try {
      if (item.milestoneId) {
        const msRes = await grantMilestonesApi.update(item.milestoneId, {
          status: next === 'submitted' ? 'done' : 'in_progress',
        });
        if (msRes.error) throw new Error(msRes.error.message || 'Could not update report status.');
      }
      await grantAuditEventsApi.recordEvent({
        application_id: item.applicationId,
        nonprofit_id: data.nonprofitId,
        event_type: next === 'submitted' ? 'export' : 'edit',
        summary: `Marked funder compliance report ${STATUS_LABELS[next].toLowerCase()} for ${item.title}.`,
      });
      data.retry();
      ctx.onDataMutated?.(['reports', 'awards', 'audit']);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not update report status.');
    }
  };

  const items: MediaGalleryModel['items'] = filtered.map((item, idx) => {
    let action: ExpandedAction;
    if (item.status === 'submitted' && mode === 'submitted') {
      action = { id: 'submitted-done', label: 'Submitted', tone: 'done', disabled: true };
    } else if (mode === 'submitted') {
      action = {
        id: 'mark-submitted',
        label: 'Mark submitted',
        tone: 'primary',
        confirm: {
          prompt: `Mark funder report for "${item.title}" (${item.funder}) submitted?`,
          confirmLabel: 'Mark submitted',
        },
      };
    } else if (mode === 'in_progress') {
      action = { id: 'mark-progress', label: 'Mark in progress', tone: 'outline' };
    } else {
      action = {
        id: 'draft-report',
        label: 'Draft report',
        tone: 'primary',
        disabled: summaryOnly,
      };
    }

    return {
      id: item.id,
      eyebrow: summaryOnly ? 'Award report' : item.funder,
      title: summaryOnly ? `Funder report ${idx + 1}` : item.title,
      meta: item.dueLabel,
      metric: STATUS_LABELS[item.status],
      action,
    };
  });

  const pendingCount = obligations.filter((item) => item.status !== 'submitted').length;

  return {
    headline: `${obligations.length} reports`,
    statusPill: pendingCount > 0 ? `${pendingCount} open` : 'All submitted',
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load funder reporting obligations.')
        : undefined),
    zeroLine: 'No funder reporting obligations on record yet.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All' },
        { id: 'pending', label: 'Pending' },
        { id: 'in_progress', label: 'In progress' },
        { id: 'submitted', label: 'Submitted' },
      ],
    },
    views: !ctx.readOnlyActor
      ? {
          activeId: mode,
          chips: [
            { id: 'draft', label: 'Draft report' },
            { id: 'in_progress', label: 'In progress' },
            { id: 'submitted', label: 'Mark submitted' },
          ],
        }
      : undefined,
    headerActions: [{ id: 'open-awards', label: 'Awards', tone: 'quiet' }],
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId as ReportLens);
        else if (groupId === 'view') setMode(chipId as ReportMode);
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'open-awards') {
          ctx.open('awards');
          return;
        }
        if (!itemId) return;
        const item = byId.get(itemId);
        if (!item) return;
        if (actionId === 'draft-report' && !summaryOnly) {
          launchGrantsSidePortalDraft(
            buildFunderComplianceReportDraft({
              id: item.applicationId,
              title: item.title,
              funder: item.funder,
              amountLabel: item.amountLabel,
              dueLabel: item.dueLabel,
              statusLabel: STATUS_LABELS[item.status],
            }),
            ctx.collapse,
          );
        } else if (actionId === 'mark-progress') {
          await updateStatus(item, 'in_progress');
        } else if (actionId === 'mark-submitted') {
          await updateStatus(item, 'submitted');
        }
      },
    },
  };
}
