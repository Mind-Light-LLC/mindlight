/**
 * Funder reports (`reports`), fixed 1x1 card in the `grants` group (pages.md, access.md).
 * Shares `queryKeys.grants.applications` and `listApplicationsEnriched` with Home and Grants,
 * counts awarded grants, and opens an expanded media-gallery stencil for governed funder
 * progress report generation grounded in live enrollment, 30-day service counts, and outcomes.
 */
import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileCheck2 } from 'lucide-react';
import { grantsApi, programOutcomesApi } from '@api';
import {
  defineCard,
  type CardModule,
  type CardState,
  type ExpandedActionEvent,
  type ExpandedStencilContext,
  type FigureModel,
  type MediaGalleryModel,
} from '@features/widgets';
import { dispatchDashboardTabNavigation } from '@lib/dashboardNavigation';
import { queryKeys } from '@lib/queryKeys';
import { useProgramsPageData } from '../../data/programsPageContext';
import { faceState } from '../CardFace';
import { launchFunderProgressDraft } from './fundingWorkbenchModel';
import {
  generateHeadlessFunderReport,
  type HeadlessFunderReportResult,
} from './headlessReportGenerator';
import { PROGRAMS_TEAL_HEX, launchProgramsSidePortal } from './programsPortalDraft';
import { buildReportsExpandedModel, pickReportProgram } from './reportsExpanded';
import {
  awardedGrantsOf,
  buildReportOutcomeHighlights,
  reportsFace,
  reportsFigureModel,
  type AwardedGrantsRead,
} from './reportsFace';

function useAwardedGrants(nonprofitId: string): AwardedGrantsRead {
  const query = useQuery({
    queryKey: queryKeys.grants.applications(nonprofitId),
    queryFn: async () => {
      const res = await grantsApi.listApplicationsEnriched(nonprofitId);
      if (res.error || !Array.isArray(res.data))
        throw new Error('Awarded grants could not be read.');
      return res.data as unknown[];
    },
    enabled: nonprofitId !== '',
    staleTime: 5 * 60_000,
    retry: false,
  });
  const awards = useMemo(() => (query.data ? awardedGrantsOf(query.data) : null), [query.data]);
  const retry = () => void query.refetch();
  if (query.isError || (query.isSuccess && awards === null))
    return { state: 'failed', awards: null, retry };
  return query.isPending
    ? { state: 'loading', awards: null, retry }
    : { state: 'ready', awards: awards ?? [], retry };
}

function useReportsFigure(): FigureModel {
  const data = useProgramsPageData();
  const awards = useAwardedGrants(data.nonprofitId);
  return reportsFigureModel(data.reads, awards);
}

function useReportsExpanded(ctx: ExpandedStencilContext): MediaGalleryModel {
  const data = useProgramsPageData();
  const awardsRead = useAwardedGrants(data.nonprofitId);
  const outcomesQuery = useQuery({
    queryKey: ['programs', 'cards', 'funder-report-outcomes', data.nonprofitId],
    queryFn: async () => (await programOutcomesApi.listForNonprofit(data.nonprofitId)).data ?? [],
    enabled: data.nonprofitId !== '',
    staleTime: 60_000,
    retry: false,
  });

  const [selectedProgramId, setSelectedProgramId] = useState<string>(data.programs[0]?.id ?? '');
  const [generatingAwardId, setGeneratingAwardId] = useState<string | null>(null);
  const [generatedByAward, setGeneratedByAward] = useState<
    Record<string, HeadlessFunderReportResult>
  >({});
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const awards = useMemo(() => awardsRead.awards ?? [], [awardsRead.awards]);
  const outcomes = useMemo(() => outcomesQuery.data ?? [], [outcomesQuery.data]);
  const generatedIds = useMemo(() => new Set(Object.keys(generatedByAward)), [generatedByAward]);

  const model = buildReportsExpandedModel({
    data,
    awardsRead,
    outcomes,
    visibility: ctx.visibility,
    selectedProgramId,
    generatingAwardId,
    generatedIds,
    statusNote,
  });

  const openSavedDraft = (
    awardId: string,
    saved: HeadlessFunderReportResult,
    programId: string | undefined,
  ) => {
    launchProgramsSidePortal(
      {
        id: `funder-progress-report-${awardId}-${programId ?? 'org'}`,
        kind: 'stewardship_note',
        artifactKind: 'funder-report',
        domainLabel: 'Programs',
        accentHex: PROGRAMS_TEAL_HEX,
        title: saved.title,
        donorName: saved.funderName,
        ...(saved.recipientEmail ? { donorEmail: saved.recipientEmail } : {}),
        subject: saved.subject,
        initialBody: saved.fullMarkdown,
        fallbackBody: saved.fullMarkdown,
        prompt: `Revise ${saved.title} using verified organization records.`,
        citations: saved.citations,
        ...(saved.orgArtifactId ? { orgArtifactId: saved.orgArtifactId } : {}),
        version: saved.version,
        autoStream: false,
      },
      ctx.collapse,
    );
  };

  const handleAction = async (event: ExpandedActionEvent) => {
    const selectedProgram = pickReportProgram(data, selectedProgramId);
    const award = awards.find((a) => a.id === event.itemId) ?? awards[0] ?? null;
    const highlights = buildReportOutcomeHighlights(data, selectedProgram, outcomes, []);

    if (event.actionId === 'open-grants') {
      ctx.collapse();
      dispatchDashboardTabNavigation('grants', 'Open Grants');
      return;
    }
    if (event.actionId === 'read-requirements' && award) {
      ctx.collapse();
      dispatchDashboardTabNavigation(`grants:${award.id}:requirements`, 'Read requirements');
      return;
    }
    if (event.actionId === 'open-draft' || event.actionId === 'open-portal') {
      const saved = award ? generatedByAward[award.id] : undefined;
      if (saved && award) {
        openSavedDraft(award.id, saved, selectedProgram?.id);
        return;
      }
      launchFunderProgressDraft(data, award, selectedProgram, highlights, ctx.collapse);
      return;
    }
    if (event.actionId === 'generate-report' && award) {
      if (generatingAwardId) return;
      setGeneratingAwardId(award.id);
      setStatusNote('Generating...');
      try {
        const res = await generateHeadlessFunderReport({
          data,
          selectedAward: award,
          selectedProgram,
          checkedHighlights: highlights,
        });
        if (!res.saved) {
          setStatusNote(null);
          throw new Error(res.errorMessage ?? 'Could not save funder progress report.');
        }
        setGeneratedByAward((prev) => ({ ...prev, [award.id]: res }));
        setStatusNote(res.stagedDistribution ? 'Saved & staged' : 'Report saved');
        ctx.onDataMutated?.(['reports']);
      } finally {
        setGeneratingAwardId(null);
      }
    }
  };

  return {
    ...model,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setSelectedProgramId(chipId);
      },
      onAction: handleAction,
    },
  };
}

export const reportsCard: CardModule = {
  card: defineCard({
    key: 'reports',
    title: 'Funder reports',
    page: 'programs',
    group: 'grants',
    hasSummaryFace: false,
    size: 'fixed',
  }),
  icon: FileCheck2,
  popup: {
    size: 'lg',
    sentence:
      'Build grounded funder progress reports from awarded grants, program enrollment, and verified outcomes.',
    source:
      'From awarded applications on the Grants page, program enrollments, 30-day service counts, and measured program outcomes.',
  },
  useCardState(): CardState {
    const data = useProgramsPageData();
    const awards = useAwardedGrants(data.nonprofitId);
    return faceState(reportsFace(data.reads, awards), () => {
      if (awards.state === 'failed') awards.retry();
      if (data.reads.programs.state === 'failed') data.retry();
    });
  },
  stencil: { kind: 'figure', useModel: useReportsFigure },
  expanded: { kind: 'media-gallery', shape: 'wide', useModel: useReportsExpanded },
};
