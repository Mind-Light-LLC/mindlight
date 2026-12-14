/**
 * Expanded `media-gallery` model for the Saved matches card (`matches`).
 * Reads saved matches from `useGrantsPageData`, lets operators filter by window,
 * promote matches to active drafting or pass/archive via `grantsApi.updateApplication`
 * (with human confirmation), or stream a tailored LOI draft in the Side Portal.
 * No em dashes.
 */
import { useMemo, useState } from 'react';
import { grantsApi } from '@api';
import {
  compactSlotMoney,
  type ExpandedAction,
  type ExpandedStencilContext,
  type MediaGalleryModel,
} from '@features/widgets';
import { useGrantsPageData } from '../../data/GrantsPageDataProvider';
import { openPhilGrantDiscovery } from '../../../workspace-v2/openPhilGrantDiscovery';
import {
  applicationFunder,
  applicationTitle,
  eligibilitySummary,
  type EnrichedApplicationRow,
} from '../../../workspace-v2/portfolio/applicationDisplay';
import {
  APPLICATIONS_LENS_VIEWS,
  applicationsInLens,
} from '../../../workspace-v2/portfolio/applicationsLensViews';
import { resolveApplicationDeadline } from '../../../workspace-v2/portfolio/deadlineModel';
import {
  buildGrantCitations,
  openGrantSidePortalDraft,
} from '../../workbench/grantSidePortalBridge';

type MatchLens = 'all' | 'soon' | 'with_ask';
type MatchActionMode = 'promote' | 'loi' | 'pass';

function buildMatchLoiDraft(row: EnrichedApplicationRow, now: Date) {
  const title = applicationTitle(row);
  const funder = applicationFunder(row);
  const fitReason = eligibilitySummary(row);
  const deadline = resolveApplicationDeadline(row, now);
  return {
    id: `grant-match-loi-${row.id}`,
    kind: 'stewardship_note' as const,
    artifactKind: 'grant-section' as const,
    eyebrowLabel: 'Saved Match LOI',
    bodyLabel: 'Letter of Inquiry',
    donorName: funder !== 'Funder not specified' ? funder : undefined,
    title: `${title} · Tailored LOI Draft`,
    subject: `Letter of Inquiry: ${title}`,
    fallbackBody: [
      `Dear ${funder !== 'Funder not specified' ? `${funder} Review Committee` : 'Grants Review Team'},`,
      '',
      `We are writing to submit a Letter of Inquiry for ${title}. Our active community programs align with your funding priorities${fitReason ? ` (${fitReason})` : ''}.`,
      '',
      'We welcome the opportunity to submit a full proposal grounded in our verified program outcomes and audited budget records.',
    ].join('\n'),
    prompt: `Stream a tailored, concise Letter of Inquiry (LOI) to ${funder} for "${title}". Ground every claim strictly in our verified organization, program, and Grants records without inventing unrecorded metrics.`,
    citations: buildGrantCitations(
      row,
      !deadline.none ? [`Funder deadline window: ${deadline.label}`] : [],
      now,
    ),
    autoStream: true,
  };
}

export function useMatchesExpandedModel(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useGrantsPageData();
  const summaryOnly = ctx.visibility === 'summary';
  const now = useMemo(() => new Date(), []);

  const [lens, setLens] = useState<MatchLens>('all');
  const [mode, setMode] = useState<MatchActionMode>('promote');
  const [resolvedIds, setResolvedIds] = useState<Record<string, 'promoted' | 'archived'>>({});
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const savedMatches = useMemo(
    () =>
      applicationsInLens(data.applications, APPLICATIONS_LENS_VIEWS.matches, now).filter(
        (row) => !resolvedIds[row.id],
      ),
    [data.applications, now, resolvedIds],
  );

  const filtered = useMemo(() => {
    return savedMatches.filter((row) => {
      if (lens === 'soon') {
        const dl = resolveApplicationDeadline(row, now);
        return !dl.none && dl.days !== null && dl.days <= 30;
      }
      if (lens === 'with_ask') {
        return typeof row.amount_requested === 'number' && row.amount_requested > 0;
      }
      return true;
    });
  }, [lens, now, savedMatches]);

  const rowById = useMemo(() => new Map(filtered.map((row) => [row.id, row])), [filtered]);

  const qualify = async (row: EnrichedApplicationRow, outcome: 'promoted' | 'archived') => {
    if (ctx.readOnlyActor) return;
    setErrorMsg(null);
    setResolvedIds((prev) => ({ ...prev, [row.id]: outcome }));
    try {
      const res = await grantsApi.updateApplication(row.id, {
        status: outcome === 'promoted' ? 'in_progress' : 'dismissed',
      });
      if (res.error) throw new Error(String(res.error.message ?? 'Qualification write failed'));
      data.retry();
      ctx.onDataMutated?.(['matches', 'applications', 'deadlines']);
    } catch (err) {
      setResolvedIds((prev) => {
        const next = { ...prev };
        delete next[row.id];
        return next;
      });
      setErrorMsg(err instanceof Error ? err.message : 'Could not update match status.');
    }
  };

  const items: MediaGalleryModel['items'] = filtered.map((row) => {
    const title = applicationTitle(row);
    const funder = applicationFunder(row);
    const deadline = resolveApplicationDeadline(row, now);
    const fit = eligibilitySummary(row);
    const metric =
      typeof row.amount_requested === 'number' && row.amount_requested > 0
        ? compactSlotMoney(row.amount_requested, 'pill')
        : 'Amount TBD';

    let action: ExpandedAction;
    if (mode === 'loi') {
      action = { id: 'loi', label: 'Draft LOI', tone: 'outline', disabled: summaryOnly };
    } else if (mode === 'pass') {
      action = {
        id: 'pass',
        label: 'Pass / archive',
        tone: 'quiet',
        confirm: {
          prompt: `Archive "${title}" as passed?`,
          confirmLabel: 'Archive',
        },
      };
    } else {
      action = {
        id: 'promote',
        label: 'Start drafting',
        tone: 'primary',
        confirm: {
          prompt: `Promote "${title}" from saved matches to active drafting?`,
          confirmLabel: 'Start drafting',
        },
      };
    }

    return {
      id: row.id,
      eyebrow: summaryOnly ? 'Saved match' : funder,
      title: summaryOnly ? 'Matched opportunity' : title,
      meta: summaryOnly
        ? deadline.none
          ? 'No deadline set'
          : deadline.label
        : [deadline.none ? 'No deadline set' : deadline.label, fit].filter(Boolean).join(' · '),
      metric,
      action,
    };
  });

  return {
    headline: `${savedMatches.length} saved`,
    statusPill: lens === 'soon' ? 'Due <= 30d' : 'Ready to qualify',
    loading: data.reads.applications.state === 'loading',
    error:
      errorMsg ??
      (data.reads.applications.state === 'failed'
        ? (data.reads.applications.error ?? 'Could not load saved matches.')
        : undefined),
    zeroLine: 'No saved grant matches yet.',
    lens: {
      activeId: lens,
      chips: [
        { id: 'all', label: 'All matches' },
        { id: 'soon', label: 'Due soon' },
        { id: 'with_ask', label: 'With amount' },
      ],
    },
    views: !ctx.readOnlyActor
      ? {
          activeId: mode,
          chips: [
            { id: 'promote', label: 'Start drafting' },
            { id: 'loi', label: 'LOI draft' },
            { id: 'pass', label: 'Pass' },
          ],
        }
      : undefined,
    headerActions: [
      { id: 'find-grants', label: 'Find grants', tone: 'primary' },
      { id: 'open-pipeline', label: 'Pipeline', tone: 'quiet' },
    ],
    items,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setLens(chipId as MatchLens);
        else if (groupId === 'view') setMode(chipId as MatchActionMode);
      },
      onAction: async ({ actionId, itemId }) => {
        if (actionId === 'find-grants') {
          openPhilGrantDiscovery({ nonprofitName: null });
          return;
        }
        if (actionId === 'open-pipeline') {
          ctx.open('applications');
          return;
        }
        if (!itemId) return;
        const row = rowById.get(itemId);
        if (!row) return;
        if (actionId === 'promote') await qualify(row, 'promoted');
        else if (actionId === 'pass') await qualify(row, 'archived');
        else if (actionId === 'loi' && !summaryOnly) {
          openGrantSidePortalDraft(buildMatchLoiDraft(row, now), ctx.collapse);
        }
      },
    },
  };
}
