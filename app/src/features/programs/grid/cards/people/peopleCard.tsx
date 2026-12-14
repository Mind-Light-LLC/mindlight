/**
 * People (`people`), a gallery card (pages.md, Programs). Its closed stencil is `figure`
 * backed by `peopleFigureModel`: the people served in the last 30 days, a server count
 * without names, so the same face serves as its summary. Its expanded stencil is
 * `graph-explorer` (`wide`, donut capacity rings) backed by `peopleExpanded.ts`, showing
 * per-program capacity rings, lens filters, drill-down metrics, cross-program referrals,
 * CSV export, and 30-day Side Portal summary.
 */
import { useMemo, useState } from 'react';
import { UsersRound } from 'lucide-react';
import { programsApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import { cardSize, defineCard } from '@features/widgets';
import type {
  CardModule,
  CardState,
  ExpandedStencilContext,
  FigureModel,
  GraphExplorerModel,
  StencilView,
} from '@features/widgets';
import { useProgramsPageData } from '../../data/programsPageContext';
import { readOf } from '../../data/programsPageData';
import { openProgramSidePortalDraft } from '../../workbench/programSidePortalBridge';
import {
  buildServiceLedgerCsv,
  triggerCsvDownload,
  useWorkbenchPeople,
} from '../../workbench/programWorkbenchData';
import { faceState } from '../CardFace';
import {
  buildLedgerCsvRows,
  buildPeopleExpandedModel,
  buildServiceSummaryDraft,
  deduplicatePeople,
  findReferralCandidate,
} from './peopleExpanded';
import { peopleFace, peopleFigureModel } from './peopleFace';

function usePeopleState(): CardState {
  const data = useProgramsPageData();
  return faceState(peopleFace(data, '1x1'), data.retry);
}

function usePeopleFigure(view: StencilView): FigureModel {
  const data = useProgramsPageData();
  return peopleFigureModel(data, view);
}

function usePeopleExpanded(ctx: ExpandedStencilContext): GraphExplorerModel {
  const data = useProgramsPageData();
  const { isFree } = useWorkspace();
  const bene = data.bodies?.bene;
  const isSummary = ctx.visibility === 'summary';
  const { people, setPeople, loading, error } = useWorkbenchPeople(
    isSummary ? '' : data.nonprofitId,
    data.programs,
    isSummary ? undefined : bene?.filtered,
    isSummary ? '' : bene?.selectedProgramId,
  );
  const [programFilter, setProgramFilter] = useState<string>('all');

  const allowedProgramIds = useMemo(() => new Set(data.programs.map((p) => p.id)), [data.programs]);
  const records = useMemo(
    () => deduplicatePeople(people, allowedProgramIds, programFilter),
    [allowedProgramIds, people, programFilter],
  );
  const touchCount = useMemo(
    () => records.reduce((sum, rec) => sum + rec.enrollments.length, 0),
    [records],
  );

  const peopleRead = isSummary ? readOf(false, null) : readOf(loading, error);

  return buildPeopleExpandedModel({
    data,
    visibility: ctx.visibility,
    peopleRead,
    people,
    programFilter,
    canRefer: !isFree,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setProgramFilter(chipId);
      },
      onAction: async ({ actionId }) => {
        if (actionId === 'open-waitlist') {
          ctx.open('waitlist');
          return;
        }
        if (actionId === 'stream-summary') {
          openProgramSidePortalDraft(buildServiceSummaryDraft(data, touchCount), ctx.collapse);
          return;
        }
        if (actionId === 'export-csv') {
          const csv = buildServiceLedgerCsv(buildLedgerCsvRows(records));
          triggerCsvDownload('programs-service-ledger-30d.csv', csv);
          return;
        }
        if (actionId === 'refer') {
          const candidate = findReferralCandidate(records, data.programs);
          if (!candidate) return;
          const { record: chosen, targetProgram } = candidate;
          const sourceEnrollment = chosen.enrollments[0];
          if (data.nonprofitId) {
            await programsApi.enrollPerson(data.nonprofitId, {
              personId: chosen.person.personId,
              programId: targetProgram.id,
              status: 'referred',
              referredFromEnrollmentId: sourceEnrollment?.hasServerId
                ? sourceEnrollment.enrollmentId
                : null,
              notes: null,
            });
          }
          setPeople((prev) =>
            prev.map((p) => {
              if (p.personId !== chosen.person.personId) return p;
              if (p.enrollments.some((e) => e.programId === targetProgram.id)) return p;
              return {
                ...p,
                enrollments: [
                  ...p.enrollments,
                  {
                    enrollmentId: `${p.personId}:${targetProgram.id}`,
                    hasServerId: false,
                    programId: targetProgram.id,
                    programName: targetProgram.name,
                    status: 'referred',
                    stage: null,
                    enrolledAt: new Date().toISOString(),
                  },
                ],
              };
            }),
          );
          ctx.onDataMutated?.(['people', 'intake']);
        }
      },
    },
  });
}

export const peopleCard: CardModule = {
  card: defineCard({
    key: 'people',
    title: 'People',
    page: 'programs',
    group: 'programs',
    hasSummaryFace: true,
    size: {
      min: cardSize(1, 1),
      max: cardSize(2, 1),
      presets: [cardSize(1, 1), cardSize(2, 1)],
      defaultSize: cardSize(1, 1),
    },
  }),
  icon: UsersRound,
  popup: {
    size: 'wide',
    sentence: "Everyone your programs serve, on each program's roster.",
    source: 'Counted on the server from enrollments and services in the last 30 days.',
  },
  useCardState: usePeopleState,
  stencil: { kind: 'figure', useModel: usePeopleFigure },
  expanded: { kind: 'graph-explorer', shape: 'wide', useModel: usePeopleExpanded },
};
