/**
 * Pure expanded stencil model builder for the Sign-ups to place card (`kanban-board`, shape `wide`).
 * Groups pending referral intakes, staged HMIS field proposals, and placed items into lanes,
 * preserves person deduplication and Tier-1 confidentiality, gates writes with `confirm`,
 * and returns totals only at summary visibility.
 */
import type { FieldProposal } from '@api';
import {
  clampStencilText,
  type ExpandedAction,
  type ExpandedChip,
  type ExpandedStencilHandlers,
  type KanbanBoardModel,
} from '@features/widgets';
import type { ProgramsPageData, ProgramsRead } from '../../data/programsPageData';
import type { ProgramSidePortalDraftPayload } from '../../workbench/programSidePortalBridge';
import type { WorkbenchEnrollment, WorkbenchPerson } from '../../workbench/programWorkbenchData';
import { countOf, expandedReadState } from '../expandedModelState';
import { countStatus, type PeopleRoll } from './peopleRoll';

export interface PendingIntakeItem {
  readonly person: WorkbenchPerson;
  readonly enrollment: WorkbenchEnrollment;
}

export interface PlacedIntakeRecord {
  readonly id: string;
  readonly title: string;
  readonly subtitle: string;
  readonly tag: string;
}

export interface IntakeExpandedInput {
  readonly data: ProgramsPageData;
  readonly visibility: 'full' | 'summary';
  readonly peopleRead: ProgramsRead;
  readonly roll: PeopleRoll | null;
  readonly people: readonly WorkbenchPerson[];
  readonly programFilter: string;
  readonly selectedItemId: string | null;
  readonly canTriage: boolean;
  readonly requestedInfoKeys: Readonly<Record<string, boolean>>;
  readonly resolvedProposalIds: Readonly<Record<string, boolean>>;
  readonly placedRecords: readonly PlacedIntakeRecord[];
  readonly handlers: ExpandedStencilHandlers;
}

export const INTAKE_PREFIX = 'intake:';
export const PROPOSAL_PREFIX = 'proposal:';

export function defaultProposalMetric(proposal: FieldProposal): string {
  return proposal.proposed.suggestedUnit
    ? `${proposal.proposed.suggestedUnit} delivered`
    : 'Service outcome';
}

/** Grounded Side Portal clarification draft when requesting info on a field proposal. */
export function buildProposalFollowUpDraft(proposal: FieldProposal): ProgramSidePortalDraftPayload {
  const worker = proposal.evidence.workerName || 'Field team';
  return {
    id: `field-proposal-followup-${proposal.id}`,
    kind: 'stewardship_note',
    artifactKind: 'program-story',
    eyebrowLabel: 'Field Report Follow-up',
    bodyLabel: 'Clarification Request',
    donorName: worker,
    title: `Clarify field report: ${proposal.proposed.summary}`,
    subject: `Quick detail check: ${proposal.proposed.summary}`,
    fallbackBody: [
      `Hi ${worker},`,
      '',
      `Before we confirm "${proposal.proposed.summary}" on the program ledger, could you verify the date, participant count, and unit recorded?`,
      '',
      'Thank you,',
    ].join('\n'),
    prompt: `Draft a brief clarification note to ${worker} about the field report "${proposal.proposed.summary}". Keep it grounded in recorded details only.`,
    citations: [`Field proposal (${proposal.id}): ${proposal.proposed.summary}`],
    autoStream: false,
  };
}

/** Deduplicate people by personId and referred enrollments by enrollmentId. */
export function buildPendingIntakes(
  people: readonly WorkbenchPerson[],
  allowedProgramIds: ReadonlySet<string>,
  programFilter: string,
): PendingIntakeItem[] {
  const seenPeople = new Set<string>();
  const seenEnrollments = new Set<string>();
  const items: PendingIntakeItem[] = [];

  for (const person of people) {
    if (seenPeople.has(person.personId)) continue;
    seenPeople.add(person.personId);
    for (const enrollment of person.enrollments) {
      if (enrollment.status !== 'referred') continue;
      if (!allowedProgramIds.has(enrollment.programId)) continue;
      if (programFilter !== 'all' && enrollment.programId !== programFilter) continue;
      if (seenEnrollments.has(enrollment.enrollmentId)) continue;
      seenEnrollments.add(enrollment.enrollmentId);
      items.push({ person, enrollment });
    }
  }
  return items;
}

function buildHeaderActions(
  selectedIntake: PendingIntakeItem | null,
  selectedProposal: FieldProposal | null,
  canTriage: boolean,
): ExpandedAction[] {
  if (selectedIntake) {
    return [
      ...(canTriage
        ? [
            {
              id: 'approve-intake',
              label: clampStencilText('Approve & place', 'cta'),
              tone: 'primary' as const,
              confirm: {
                prompt: clampStencilText(
                  `Approve and place ${selectedIntake.person.displayName} in ${selectedIntake.enrollment.programName}?`,
                  'calloutNote',
                ),
                confirmLabel: 'Place',
              },
            },
            {
              id: 'request-info',
              label: clampStencilText('Request info', 'cta'),
              tone: 'outline' as const,
            },
          ]
        : []),
      {
        id: 'intake-followup',
        label: clampStencilText('Follow-up email', 'cta'),
        tone: 'quiet' as const,
      },
    ];
  }
  if (selectedProposal && canTriage) {
    const metricName = defaultProposalMetric(selectedProposal);
    return [
      {
        id: 'accept-proposal',
        label: clampStencilText('Confirm outcome', 'cta'),
        tone: 'primary',
        confirm: {
          prompt: clampStencilText(
            `Confirm field report "${selectedProposal.proposed.summary}" as ${metricName}?`,
            'calloutNote',
          ),
          confirmLabel: 'Confirm',
        },
      },
      {
        id: 'flag-proposal',
        label: clampStencilText('Request info', 'cta'),
        tone: 'outline',
      },
    ];
  }
  return [];
}

export function buildIntakeExpandedModel(input: IntakeExpandedInput): KanbanBoardModel {
  const {
    data,
    visibility,
    peopleRead,
    roll,
    people,
    programFilter,
    selectedItemId,
    canTriage,
    requestedInfoKeys,
    resolvedProposalIds,
    placedRecords,
  } = input;
  const readState = expandedReadState(data.reads.programs, data.reads.fieldReports, peopleRead);
  const allowedProgramIds = new Set(data.programs.map((p) => p.id));

  const pendingProposals = data.fieldReports.proposals.filter((p) => !resolvedProposalIds[p.id]);

  if (visibility === 'summary') {
    const counts = roll
      ? countStatus(roll, 'referred', allowedProgramIds)
      : { people: 0, byProgram: new Map<string, number>() };
    const totalPending = counts.people + pendingProposals.length;
    return {
      ...readState,
      headline: countOf(counts.people, 'person', 'people'),
      statusPill: 'Totals only',
      lanes: [],
      zeroLine:
        totalPending === 0
          ? 'No pending sign-ups or field proposals.'
          : `${countOf(counts.people, 'person', 'people')} referred and ${countOf(pendingProposals.length, 'field proposal')} waiting. Totals only.`,
    };
  }

  const activeFilter =
    programFilter !== 'all' && allowedProgramIds.has(programFilter) ? programFilter : 'all';
  const pendingIntakes = buildPendingIntakes(people, allowedProgramIds, activeFilter);
  const filteredProposals =
    activeFilter === 'all'
      ? pendingProposals
      : pendingProposals.filter((p) => p.program_id === activeFilter || p.program_id === null);

  const defaultId = pendingIntakes[0]
    ? `${INTAKE_PREFIX}${pendingIntakes[0].enrollment.enrollmentId}`
    : filteredProposals[0]
      ? `${PROPOSAL_PREFIX}${filteredProposals[0].id}`
      : null;

  const activeSelectedId =
    selectedItemId &&
    (pendingIntakes.some(
      (i) => `${INTAKE_PREFIX}${i.enrollment.enrollmentId}` === selectedItemId,
    ) ||
      filteredProposals.some((p) => `${PROPOSAL_PREFIX}${p.id}` === selectedItemId))
      ? selectedItemId
      : defaultId;

  const selectedIntake =
    pendingIntakes.find(
      (i) => `${INTAKE_PREFIX}${i.enrollment.enrollmentId}` === activeSelectedId,
    ) ?? null;
  const selectedProposal =
    filteredProposals.find((p) => `${PROPOSAL_PREFIX}${p.id}` === activeSelectedId) ?? null;

  const chips: ExpandedChip[] = [
    { id: 'all', label: 'All programs' },
    ...data.programs.map((program) => ({
      id: program.id,
      label: clampStencilText(program.name, 'chip'),
    })),
  ];

  const totalWaiting = pendingIntakes.length + filteredProposals.length;
  const headerActions = buildHeaderActions(selectedIntake, selectedProposal, canTriage);

  return {
    ...readState,
    headline: countOf(pendingIntakes.length, 'referral'),
    statusPill:
      filteredProposals.length > 0
        ? clampStencilText(`${filteredProposals.length} field reports`, 'chip')
        : undefined,
    lens: data.programs.length > 0 ? { chips, activeId: activeFilter } : undefined,
    headerActions,
    lanes: [
      {
        id: 'referred',
        title: 'Referred sign-ups',
        totalLabel: countOf(pendingIntakes.length, 'person', 'people'),
        active: Boolean(selectedIntake),
        cards: pendingIntakes.map((item) => {
          const cardId = `${INTAKE_PREFIX}${item.enrollment.enrollmentId}`;
          const infoSent = Boolean(requestedInfoKeys[item.enrollment.enrollmentId]);
          const isSelected = cardId === activeSelectedId;
          const tag = item.person.restricted
            ? 'Confidential'
            : isSelected
              ? 'Selected'
              : 'Referral';
          return {
            id: cardId,
            title: clampStencilText(item.person.displayName, 'rowTitle'),
            subtitle: clampStencilText(item.enrollment.programName, 'rowTitle'),
            amount: infoSent ? 'Info sent' : 'Pending',
            tag: clampStencilText(tag, 'chip'),
          };
        }),
      },
      {
        id: 'proposals',
        title: 'Field proposals',
        totalLabel: countOf(filteredProposals.length, 'report'),
        active: Boolean(selectedProposal),
        cards: filteredProposals.map((proposal) => {
          const cardId = `${PROPOSAL_PREFIX}${proposal.id}`;
          const isSelected = cardId === activeSelectedId;
          const flagged = Boolean(requestedInfoKeys[proposal.id]);
          const qty =
            proposal.proposed.suggestedValue !== null &&
            proposal.proposed.suggestedValue !== undefined
              ? `${proposal.proposed.suggestedValue.toLocaleString('en-US')} ${proposal.proposed.suggestedUnit || 'units'}`
              : 'Review';
          return {
            id: cardId,
            title: clampStencilText(proposal.proposed.summary, 'rowTitle'),
            subtitle: clampStencilText(proposal.evidence.workerName || 'Field report', 'rowTitle'),
            amount: clampStencilText(flagged ? 'Info sent' : qty, 'chip'),
            tag: clampStencilText(isSelected ? 'Selected' : 'Field report', 'chip'),
          };
        }),
      },
      {
        id: 'placed',
        title: 'Placed & confirmed',
        totalLabel: countOf(placedRecords.length, 'item'),
        cards: placedRecords.map((rec) => ({
          id: rec.id,
          title: clampStencilText(rec.title, 'rowTitle'),
          subtitle: clampStencilText(rec.subtitle, 'rowTitle'),
          amount: 'Done',
          tag: clampStencilText(rec.tag, 'chip'),
        })),
      },
    ],
    handlers: input.handlers,
    zeroLine:
      totalWaiting === 0 && placedRecords.length === 0
        ? 'No pending sign-ups or field proposals.'
        : 'Select a program to view sign-ups.',
  };
}
