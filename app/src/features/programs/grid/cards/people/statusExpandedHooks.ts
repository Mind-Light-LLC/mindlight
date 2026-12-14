/**
 * React model hooks for the expanded Waitlist (`action-queue`) and Sign-ups to place
 * (`kanban-board`) stencils. Reads real data from ProgramsPageData, useWorkbenchPeople,
 * and name-stripped PeopleRoll at summary visibility, and routes governed writes to
 * managePrograms, programsApi, and fieldProposalReviewApi.
 */
import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { fieldProposalReviewApi, managePrograms, programsApi } from '@api';
import { useWorkspace } from '@contexts/WorkspaceContext';
import type { ActionQueueModel, ExpandedStencilContext, KanbanBoardModel } from '@features/widgets';
import { useProgramsPageData } from '../../data/programsPageContext';
import { readOf, type ProgramsRead } from '../../data/programsPageData';
import { openProgramSidePortalDraft } from '../../workbench/programSidePortalBridge';
import { useWorkbenchPeople } from '../../workbench/programWorkbenchData';
import { buildIntakeFollowUpDraft } from '../../workbench/programWorkbenchDrafts';
import {
  INTAKE_PREFIX,
  PROPOSAL_PREFIX,
  buildIntakeExpandedModel,
  buildPendingIntakes,
  buildProposalFollowUpDraft,
  defaultProposalMetric,
  type PlacedIntakeRecord,
} from './intakeExpanded';
import { peopleRollKey } from './peopleRead';
import { peopleRollOf, type PeopleRoll } from './peopleRoll';
import {
  buildSeatOfferDraft,
  buildWaitlistExpandedModel,
  buildWaitlistQueue,
} from './waitlistExpanded';

/** Invalidates the closed-face people roll query when a QueryClient is mounted. */
function useOptionalRereadRoll(nonprofitId: string): () => void {
  const client = useContext(QueryClientContext);
  return useCallback(() => {
    if (client && nonprofitId) {
      void client.invalidateQueries({ queryKey: peopleRollKey(nonprofitId) });
    }
  }, [client, nonprofitId]);
}

function deduplicateRawPeople(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const root = data as Record<string, unknown>;
  if (!Array.isArray(root.people)) return data;
  const seen = new Set<string>();
  const unique: unknown[] = [];
  for (const row of root.people) {
    if (typeof row === 'object' && row !== null) {
      const id = (row as Record<string, unknown>).id;
      if (typeof id === 'string' && id.trim() !== '') {
        if (seen.has(id.trim())) continue;
        seen.add(id.trim());
      }
    }
    unique.push(row);
  }
  return { ...root, people: unique };
}

/** Reads `listPeople` and immediately folds to name-stripped `PeopleRoll` at summary visibility. */
function useSummaryRoll(
  nonprofitId: string,
  enabled: boolean,
): { roll: PeopleRoll | null; read: ProgramsRead } {
  const [roll, setRoll] = useState<PeopleRoll | null>(null);
  const [loading, setLoading] = useState<boolean>(enabled && Boolean(nonprofitId));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || !nonprofitId) {
      setRoll(null);
      setLoading(false);
      setError(null);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setError(null);
    void Promise.resolve(programsApi.listPeople(nonprofitId))
      .then((res) => {
        if (cancelled) return;
        if (res?.error) {
          setError('Could not load people counts.');
          setRoll(null);
        } else {
          const parsed = peopleRollOf(deduplicateRawPeople(res?.data));
          if (!parsed) {
            setError('People counts returned an unreadable response.');
            setRoll(null);
          } else {
            setRoll(parsed);
          }
        }
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setError('Could not load people counts.');
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, nonprofitId]);

  return { roll, read: readOf(loading, error) };
}

export function useWaitlistExpanded(ctx: ExpandedStencilContext): ActionQueueModel {
  const data = useProgramsPageData();
  const { isFree } = useWorkspace();
  const reread = useOptionalRereadRoll(data.nonprofitId);
  const bene = data.bodies?.bene;
  const isSummary = ctx.visibility === 'summary';
  const summary = useSummaryRoll(data.nonprofitId, isSummary);
  const { people, setPeople, loading, error } = useWorkbenchPeople(
    isSummary ? '' : data.nonprofitId,
    data.programs,
    isSummary ? undefined : bene?.filtered,
    isSummary ? '' : bene?.selectedProgramId,
  );
  const [programFilter, setProgramFilter] = useState<string>('all');
  const [promotedIds, setPromotedIds] = useState<Record<string, boolean>>({});

  useEffect(() => () => reread(), [reread]);

  const allowedProgramIds = useMemo(() => new Set(data.programs.map((p) => p.id)), [data.programs]);
  const queue = useMemo(
    () => buildWaitlistQueue(people, allowedProgramIds),
    [allowedProgramIds, people],
  );

  return buildWaitlistExpandedModel({
    data,
    visibility: ctx.visibility,
    peopleRead: isSummary ? summary.read : readOf(loading, error),
    roll: summary.roll,
    people,
    programFilter,
    canPromote: !isFree,
    promotedIds,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setProgramFilter(chipId);
      },
      onAction: async ({ actionId, itemId }) => {
        if (!itemId) return;
        const item = queue.find((q) => q.enrollment.enrollmentId === itemId);
        if (!item) return;
        if (actionId === 'seat-offer') {
          openProgramSidePortalDraft(buildSeatOfferDraft(item), ctx.collapse);
          return;
        }
        if (actionId === 'promote') {
          if (data.nonprofitId) {
            if (item.enrollment.hasServerId) {
              await managePrograms({
                programAction: 'update_beneficiary',
                nonprofitId: data.nonprofitId,
                data: { id: item.enrollment.enrollmentId, status: 'active' },
              });
            } else {
              await programsApi.enrollPerson(data.nonprofitId, {
                personId: item.person.personId,
                programId: item.enrollment.programId,
                status: 'active',
              });
            }
          }
          setPromotedIds((prev) => ({ ...prev, [itemId]: true }));
          setPeople((prev) =>
            prev.map((p) =>
              p.personId !== item.person.personId
                ? p
                : {
                    ...p,
                    enrollments: p.enrollments.map((e) =>
                      e.enrollmentId === itemId ? { ...e, status: 'active' } : e,
                    ),
                  },
            ),
          );
          await bene?.reload?.();
          reread();
          ctx.onDataMutated?.(['waitlist', 'people', 'enrolled']);
        }
      },
    },
  });
}

export function useIntakeExpanded(ctx: ExpandedStencilContext): KanbanBoardModel {
  const data = useProgramsPageData();
  const { isFree } = useWorkspace();
  const reread = useOptionalRereadRoll(data.nonprofitId);
  const bene = data.bodies?.bene;
  const isSummary = ctx.visibility === 'summary';
  const summary = useSummaryRoll(data.nonprofitId, isSummary);
  const { people, setPeople, loading, error } = useWorkbenchPeople(
    isSummary ? '' : data.nonprofitId,
    data.programs,
    isSummary ? undefined : bene?.filtered,
    isSummary ? '' : bene?.selectedProgramId,
  );

  const allowedProgramIds = useMemo(() => new Set(data.programs.map((p) => p.id)), [data.programs]);
  const initialFilter =
    ctx.initialFilter?.item && allowedProgramIds.has(ctx.initialFilter.item)
      ? ctx.initialFilter.item
      : 'all';
  const [programFilter, setProgramFilter] = useState<string>(initialFilter);
  const [selectedItemId, setSelectedItemId] = useState<string | null>(null);
  const [requestedInfoKeys, setRequestedInfoKeys] = useState<Record<string, boolean>>({});
  const [resolvedProposalIds, setResolvedProposalIds] = useState<Record<string, boolean>>({});
  const [placedRecords, setPlacedRecords] = useState<PlacedIntakeRecord[]>([]);

  useEffect(() => {
    setProgramFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => () => reread(), [reread]);

  const pendingIntakes = useMemo(
    () => buildPendingIntakes(people, allowedProgramIds, programFilter),
    [allowedProgramIds, people, programFilter],
  );
  const pendingProposals = useMemo(
    () =>
      data.fieldReports.proposals.filter(
        (p) =>
          !resolvedProposalIds[p.id] &&
          (programFilter === 'all' || p.program_id === programFilter || p.program_id === null),
      ),
    [data.fieldReports.proposals, programFilter, resolvedProposalIds],
  );

  const defaultId = pendingIntakes[0]
    ? `${INTAKE_PREFIX}${pendingIntakes[0].enrollment.enrollmentId}`
    : pendingProposals[0]
      ? `${PROPOSAL_PREFIX}${pendingProposals[0].id}`
      : null;
  const activeSelectedId =
    selectedItemId &&
    (pendingIntakes.some(
      (i) => `${INTAKE_PREFIX}${i.enrollment.enrollmentId}` === selectedItemId,
    ) ||
      pendingProposals.some((p) => `${PROPOSAL_PREFIX}${p.id}` === selectedItemId))
      ? selectedItemId
      : defaultId;

  return buildIntakeExpandedModel({
    data,
    visibility: ctx.visibility,
    peopleRead: isSummary ? summary.read : readOf(loading, error),
    roll: summary.roll,
    people,
    programFilter,
    selectedItemId: activeSelectedId,
    canTriage: !isFree,
    requestedInfoKeys,
    resolvedProposalIds,
    placedRecords,
    handlers: {
      onSelectChip: ({ groupId, chipId }) => {
        if (groupId === 'lens') setProgramFilter(chipId);
      },
      onSelectItem: (itemId) => setSelectedItemId(itemId),
      onAction: async ({ actionId }) => {
        const selectedIntake =
          pendingIntakes.find(
            (i) => `${INTAKE_PREFIX}${i.enrollment.enrollmentId}` === activeSelectedId,
          ) ?? null;
        const selectedProposal =
          pendingProposals.find((p) => `${PROPOSAL_PREFIX}${p.id}` === activeSelectedId) ?? null;

        if (selectedIntake) {
          const key = selectedIntake.enrollment.enrollmentId;
          if (actionId === 'intake-followup') {
            openProgramSidePortalDraft(
              buildIntakeFollowUpDraft(
                selectedIntake.person,
                selectedIntake.enrollment,
                selectedIntake.enrollment.programId,
                selectedIntake.enrollment.programName,
              ),
              ctx.collapse,
            );
            return;
          }
          if (actionId === 'request-info') {
            if (data.nonprofitId && selectedIntake.enrollment.hasServerId) {
              await managePrograms({
                programAction: 'update_beneficiary',
                nonprofitId: data.nonprofitId,
                data: { id: key, notes: 'Additional intake details requested.' },
              });
            } else {
              openProgramSidePortalDraft(
                buildIntakeFollowUpDraft(
                  selectedIntake.person,
                  selectedIntake.enrollment,
                  selectedIntake.enrollment.programId,
                  selectedIntake.enrollment.programName,
                ),
                ctx.collapse,
              );
            }
            setRequestedInfoKeys((prev) => ({ ...prev, [key]: true }));
            ctx.onDataMutated?.(['intake']);
            return;
          }
          if (actionId === 'approve-intake') {
            if (data.nonprofitId) {
              if (selectedIntake.enrollment.hasServerId) {
                await managePrograms({
                  programAction: 'update_beneficiary',
                  nonprofitId: data.nonprofitId,
                  data: { id: key, status: 'active' },
                });
              } else {
                await programsApi.enrollPerson(data.nonprofitId, {
                  personId: selectedIntake.person.personId,
                  programId: selectedIntake.enrollment.programId,
                  status: 'active',
                  referredFromEnrollmentId: null,
                });
              }
            }
            setPeople((prev) =>
              prev.map((p) =>
                p.personId !== selectedIntake.person.personId
                  ? p
                  : {
                      ...p,
                      enrollments: p.enrollments.map((e) =>
                        e.enrollmentId === key ? { ...e, status: 'active' } : e,
                      ),
                    },
              ),
            );
            setPlacedRecords((prev) => [
              {
                id: `placed-${key}`,
                title: selectedIntake.person.displayName,
                subtitle: selectedIntake.enrollment.programName,
                tag: 'Placed',
              },
              ...prev,
            ]);
            await bene?.reload?.();
            reread();
            ctx.onDataMutated?.(['intake', 'people', 'enrolled']);
          }
          return;
        }

        if (selectedProposal) {
          if (actionId === 'flag-proposal') {
            setRequestedInfoKeys((prev) => ({ ...prev, [selectedProposal.id]: true }));
            openProgramSidePortalDraft(buildProposalFollowUpDraft(selectedProposal), ctx.collapse);
            return;
          }
          if (actionId === 'accept-proposal') {
            const metricName = defaultProposalMetric(selectedProposal);
            if (data.nonprofitId) {
              await fieldProposalReviewApi.accept({
                nonprofitId: data.nonprofitId,
                proposalId: selectedProposal.id,
                metricName,
                metricAchieved: selectedProposal.proposed.suggestedValue ?? undefined,
                metricUnit: selectedProposal.proposed.suggestedUnit ?? undefined,
              });
            }
            setResolvedProposalIds((prev) => ({ ...prev, [selectedProposal.id]: true }));
            setPlacedRecords((prev) => [
              {
                id: `confirmed-${selectedProposal.id}`,
                title: selectedProposal.proposed.summary,
                subtitle: metricName,
                tag: 'Confirmed',
              },
              ...prev,
            ]);
            ctx.onDataMutated?.(['intake', 'field_reports']);
          }
        }
      },
    },
  });
}
