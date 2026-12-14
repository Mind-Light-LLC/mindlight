/**
 * "Since you last looked" as a stencil card module (pages.md: 1x2 to 2x2, default 2x2).
 * Records the viewer's Home visit once per session through `useHomeVisit`, cuts the
 * activity feed at the visit before it, feeds `FeedStencil`, and opens a `dossier-split`
 * expanded stencil where operators inspect provenance, tie out records, mark updates
 * reviewed, or open grounded drafts in Side Portal.
 */
import { useEffect, useMemo, useState } from 'react';
import { History } from 'lucide-react';
import type { OrgActivityRow } from '@api';
import { cardSize as s, defineCard, tabDoor } from '@features/widgets';
import type {
  CardModule,
  CardSizeClass,
  CardState,
  DossierSplitModel,
  ExpandedAction,
  ExpandedStencilContext,
  FeedModel,
  StencilView,
} from '@features/widgets';
import { useHomePageData } from '../../data/HomePageDataProvider';
import { useHomeShell } from '../../homeShell';
import { openHomeSidePortalDraft } from '../../workbench/homeSidePortalBridge';
import { HOME_CARD_GROUP, cardStateOf } from '../homeCard';
import { buildSincePhilBrief } from './sinceBriefModel';
import {
  TAB_FOR_DISCIPLINE,
  buildSinceDailyDigestDraft,
  buildSinceDossierDetail,
  buildSinceFollowUpDraft,
  classifySinceRow,
  formatSinceBadge,
  type SinceCategory,
  type SinceViewMode,
} from './sinceDossierModel';
import { SINCE_EMPTY_SENTENCE, SINCE_EMPTY_TITLE, sinceFace } from './sinceFace';
import { useHomeVisit } from './useHomeVisit';

export const sinceCard = defineCard({
  key: 'since',
  title: 'Since you last looked',
  page: 'home',
  group: HOME_CARD_GROUP,
  hasSummaryFace: true,
  size: { min: s(1, 2), max: s(2, 2), presets: [s(1, 2), s(2, 2)], defaultSize: s(2, 2) },
});

function useSinceModel(sizeClass: CardSizeClass) {
  const data = useHomePageData();
  const { userId } = useHomeShell();
  const { visit, retryVisit } = useHomeVisit(data.nonprofitId, data.lastVisit, userId);
  const face = sinceFace(
    { activity: data.activity, lastVisit: visit, reads: data.reads },
    sizeClass,
  );
  const retry = () => {
    retryVisit();
    data.retry();
  };
  return { data, face, retry };
}

function useSinceState(): CardState {
  const { face, retry } = useSinceModel('large');
  return cardStateOf(face, retry, {
    title: SINCE_EMPTY_TITLE,
    action: tabDoor('home:phil', 'What Phil ran'),
  });
}

function useSinceFeed(view: StencilView): FeedModel {
  const { data, face } = useSinceModel(view.sizeClass);
  if (face.state !== 'ready') {
    return { entries: [], span: 'recently', zeroLine: SINCE_EMPTY_SENTENCE };
  }
  const span = face.sinceLabel ? face.sinceLabel.replace(/^Since /, 'since ') : 'recently';
  const zeroLine = face.allRows.length === 0 ? face.line : SINCE_EMPTY_SENTENCE;

  if (view.visibility === 'summary') {
    return {
      entries: face.allRows.map((_, idx) => ({
        id: `summary-${idx}`,
        title: 'Workspace change',
        at: '',
        when: '',
      })),
      span,
      zeroLine,
    };
  }

  const activityById = new Map<string, OrgActivityRow>();
  for (const raw of data.activity.rows) {
    activityById.set(raw.id, raw);
  }
  const brief = buildSincePhilBrief(face.allRows, face.split, data.ledger.approvals.length);

  return {
    entries: face.allRows.map((row) => {
      const raw = activityById.get(row.id);
      return {
        id: row.id,
        title: row.title,
        detail: `${row.disciplineLabel} · ${row.teamImpact}`,
        at: row.at ?? raw?.occurredAt ?? '',
        when: row.when,
        actor: {
          name: row.actorName,
          avatarUrl: row.avatarUrl,
          role: row.actorRole,
          isAgent: row.isAgent,
        },
        disciplineColor: row.disciplineColor,
        disciplineLabel: row.disciplineLabel,
      };
    }),
    span,
    zeroLine,
    brief,
    split: face.split,
  };
}

function useSinceExpanded(ctx: ExpandedStencilContext): DossierSplitModel {
  const { data, face } = useSinceModel('large');
  const { setActiveTab } = useHomeShell();
  const [category, setCategory] = useState<SinceCategory>('all');
  const [viewMode, setViewMode] = useState<SinceViewMode>('feed');
  const [selectedId, setSelectedId] = useState<string | null>(ctx.initialFilter?.item ?? null);
  const [reviewedIds, setReviewedIds] = useState<Set<string>>(() => new Set());
  const [receipt, setReceipt] = useState<string | null>(null);
  const summary = ctx.visibility === 'summary';

  useEffect(() => {
    if (ctx.initialFilter?.item) setSelectedId(ctx.initialFilter.item);
  }, [ctx.initialFilter?.item]);

  const rawById = useMemo(() => {
    const map = new Map<string, OrgActivityRow>();
    for (const raw of data.activity.rows) map.set(raw.id, raw);
    return map;
  }, [data.activity.rows]);

  const allRows = useMemo(() => (face.state === 'ready' ? face.allRows : []), [face]);
  const categoryCounts = useMemo(() => {
    let money = 0;
    let programs = 0;
    let filings = 0;
    for (const row of allRows) {
      const bucket = classifySinceRow(row, rawById.get(row.id));
      if (bucket === 'money') money += 1;
      else if (bucket === 'programs') programs += 1;
      else if (bucket === 'filings') filings += 1;
    }
    return { money, programs, filings };
  }, [allRows, rawById]);

  const visible = useMemo(() => {
    if (summary) return [];
    if (category === 'all') return allRows;
    return allRows.filter((row) => classifySinceRow(row, rawById.get(row.id)) === category);
  }, [allRows, category, rawById, summary]);

  const activeId =
    selectedId && visible.some((row) => row.id === selectedId)
      ? selectedId
      : (visible[0]?.id ?? null);
  const activeRow = visible.find((row) => row.id === activeId) ?? null;
  const sinceWindow =
    face.state === 'ready' && face.sinceLabel ? face.sinceLabel : 'Yesterday to now';

  const handleAction = (actionId: string, itemId?: string) => {
    if (actionId === 'open-phil-ledger') {
      setActiveTab('home:phil');
      ctx.collapse();
      return;
    }
    if (actionId === 'export-daily-digest') {
      openHomeSidePortalDraft(
        buildSinceDailyDigestDraft(data.nonprofitId, allRows, sinceWindow, categoryCounts),
        ctx.collapse,
      );
      return;
    }
    const row = allRows.find((r) => r.id === (itemId ?? activeId));
    if (!row) return;
    if (actionId === 'open-record') {
      setActiveTab(TAB_FOR_DISCIPLINE[row.disciplineKey] ?? 'home:phil');
      ctx.collapse();
      return;
    }
    if (actionId === 'toggle-review') {
      setReviewedIds((prev) => {
        const next = new Set(prev);
        const wasReviewed = next.has(row.id);
        if (wasReviewed) next.delete(row.id);
        else next.add(row.id);
        setReceipt(
          wasReviewed ? `Marked "${row.title}" unreviewed.` : `Marked "${row.title}" reviewed.`,
        );
        return next;
      });
      return;
    }
    if (actionId === 'draft-followup') {
      openHomeSidePortalDraft(buildSinceFollowUpDraft(row, rawById.get(row.id)), ctx.collapse);
    }
  };

  const headerActions: ExpandedAction[] = [
    ...(!summary
      ? [{ id: 'export-daily-digest', label: 'Export daily digest', tone: 'primary' as const }]
      : []),
    { id: 'open-phil-ledger', label: 'What Phil ran', tone: 'quiet' },
  ];

  const detail = activeRow
    ? buildSinceDossierDetail(
        activeRow,
        rawById.get(activeRow.id),
        viewMode,
        reviewedIds.has(activeRow.id),
      )
    : null;

  return {
    loading: face.state === 'loading',
    error: face.state === 'failed' ? face.sentence : undefined,
    headline:
      allRows.length === 0
        ? 'No updates'
        : `${allRows.length} ${allRows.length === 1 ? 'update' : 'updates'}`,
    statusPill: receipt ?? sinceWindow,
    lens: {
      activeId: category,
      chips: [
        { id: 'all', label: `All updates (${allRows.length})` },
        { id: 'money', label: `Money & gifts (${categoryCounts.money})` },
        { id: 'programs', label: `Programs (${categoryCounts.programs})` },
        { id: 'filings', label: `Filings (${categoryCounts.filings})` },
      ],
    },
    views: {
      activeId: viewMode,
      chips: [
        { id: 'feed', label: 'View feed' },
        { id: 'sources', label: 'Sources' },
      ],
    },
    headerActions,
    listTitle: 'VERIFIED OVERNIGHT ACTIVITY',
    items: visible.map((row) => ({
      id: row.id,
      title: row.title,
      sub: `${row.disciplineLabel} · ${row.when || 'Recent'}`,
      badge: formatSinceBadge(row, rawById.get(row.id), reviewedIds.has(row.id)),
    })),
    selectedId: activeId,
    detail,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (
          groupId === 'lens' &&
          (chipId === 'all' || chipId === 'money' || chipId === 'programs' || chipId === 'filings')
        ) {
          setCategory(chipId);
        }
        if (groupId === 'view' && (chipId === 'feed' || chipId === 'sources')) {
          setViewMode(chipId);
        }
      },
      onSelectItem: (itemId) => setSelectedId(itemId),
      onAction: ({ actionId, itemId }) => handleAction(actionId, itemId),
    },
    zeroLine: summary
      ? 'Totals only. Open this card from a full-access role to review individual updates.'
      : category !== 'all' && allRows.length > 0
        ? 'No updates in this category since your last visit.'
        : 'Nothing has changed since your last visit.',
  };
}

export const sinceModule: CardModule = {
  card: sinceCard,
  icon: History,
  popup: {
    size: 'lg',
    sentence: 'What Phil and your team changed in the record since your last visit.',
    source:
      'From the workspace governance and audit feed, cut at your last recorded visit to Home.',
  },
  useCardState: useSinceState,
  stencil: { kind: 'feed', useModel: useSinceFeed },
  expanded: { kind: 'dossier-split', shape: 'wide', useModel: useSinceExpanded },
};
